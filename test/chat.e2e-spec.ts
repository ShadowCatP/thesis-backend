import { DbService } from '../src/db/db.service';
import { io, type Socket } from 'socket.io-client';
import {
  createE2eApp,
  createE2eUser,
  type E2eApp,
  type E2eUser,
} from './create-e2e-app';

type ChatMessage = {
  id: string;
  userId: string;
  username: string;
  color: string;
  role: 'viewer' | 'moderator' | 'owner';
  content: string;
  sentAt: string;
};

type DeletedMessage = {
  messageId: string;
  deletedBy: 'moderator' | 'owner';
};

describe('Chat gateway', () => {
  let app: E2eApp;
  let db: DbService;
  let owner: E2eUser;
  let otherOwner: E2eUser;
  let moderator: E2eUser;
  let viewer: E2eUser;
  let streamId: string;
  let otherStreamId: string;
  let appUrl: string;
  let sockets: Socket[] = [];

  beforeAll(async () => {
    app = await createE2eApp();
    await app.listen(0, '127.0.0.1');
    appUrl = await app.getUrl();
    db = app.get(DbService);

    [owner, otherOwner, moderator, viewer] = await Promise.all([
      createE2eUser(app),
      createE2eUser(app),
      createE2eUser(app),
      createE2eUser(app),
    ]);

    const [ownerStream, otherStream] = await Promise.all([
      db.stream.create({
        data: {
          userId: owner.id,
          streamKey: `chat-e2e-stream-${owner.id}`,
        },
      }),
      db.stream.create({
        data: {
          userId: otherOwner.id,
          streamKey: `chat-e2e-stream-${otherOwner.id}`,
        },
      }),
    ]);
    streamId = ownerStream.id;
    otherStreamId = otherStream.id;
  });

  afterEach(() => {
    for (const socket of sockets) {
      socket.disconnect();
    }
    sockets = [];
  });

  afterAll(async () => {
    if (!app) return;

    try {
      for (const user of [owner, otherOwner, moderator, viewer]) {
        if (user?.id) {
          await db.user.delete({ where: { id: user.id } });
        }
      }
    } finally {
      await app.close();
    }
  });

  it('delivers messages only to clients in same room', async () => {
    const roomAClient = await connectClient();
    const roomBClient = await connectClient();
    const sender = await connectClient(owner.cookies);

    await joinRoom(roomAClient, streamId);
    await joinRoom(roomBClient, otherStreamId);
    await joinRoom(sender, streamId);

    const roomAMessage = waitForEvent<ChatMessage>(roomAClient, 'message');
    const roomBMessage = waitForEvent<ChatMessage>(roomBClient, 'message', 100);
    sender.emit('sendMessage', {
      streamId,
      content: 'room A only',
    });

    await expect(roomAMessage).resolves.toEqual(
      expect.objectContaining({ content: 'room A only', userId: owner.id }),
    );
    await expect(roomBMessage).rejects.toThrow('Timed out');
  });

  it('delivers messages from one authenticated user to another in the same room', async () => {
    const sender = await connectClient(owner.cookies);
    const recipient = await connectClient(viewer.cookies);

    await joinRoom(sender, streamId);
    await joinRoom(recipient, streamId);

    const receivedMessage = waitForEvent<ChatMessage>(recipient, 'message');
    sender.emit('sendMessage', {
      streamId,
      content: 'authenticated user message',
    });

    await expect(receivedMessage).resolves.toEqual(
      expect.objectContaining({
        userId: owner.id,
        username: owner.username,
        content: 'authenticated user message',
      }),
    );
  });

  it('allows anonymous users to receive messages but not send them', async () => {
    const anonymousReceiver = await connectClient();
    const authenticatedSender = await connectClient(owner.cookies);

    await joinRoom(anonymousReceiver, streamId);
    await joinRoom(authenticatedSender, streamId);

    const messagePromise = waitForEvent<ChatMessage>(
      anonymousReceiver,
      'message',
    );
    authenticatedSender.emit('sendMessage', {
      streamId,
      content: 'hello from authenticated user',
    });

    await expect(messagePromise).resolves.toEqual(
      expect.objectContaining({
        userId: owner.id,
        username: owner.username,
        content: 'hello from authenticated user',
        role: 'owner',
      }),
    );

    const anonymousSender = await connectClient();
    await joinRoom(anonymousSender, streamId);
    const unexpectedMessage = waitForEvent<ChatMessage>(
      anonymousReceiver,
      'message',
      100,
    );
    anonymousSender.emit('sendMessage', {
      streamId,
      content: 'anonymous message',
    });

    await expect(unexpectedMessage).rejects.toThrow('Timed out');
  });

  it('lets moderator and owner delete messages, broadcasts deletion, and rejects viewer', async () => {
    await grantModerator();

    const ownerClient = await connectClient(owner.cookies);
    const moderatorClient = await connectClient(moderator.cookies);
    const viewerClient = await connectClient(viewer.cookies);
    const anonymousClient = await connectClient();
    const clients = [
      ownerClient,
      moderatorClient,
      viewerClient,
      anonymousClient,
    ];

    for (const client of clients) {
      await joinRoom(client, streamId);
    }

    const messages = clients.map((client) =>
      waitForEvent<ChatMessage>(client, 'message'),
    );
    ownerClient.emit('sendMessage', {
      streamId,
      content: 'message to delete',
    });
    const [message] = await Promise.all(messages);

    const viewerException = waitForEvent<{
      status: string;
      message: string;
    }>(viewerClient, 'exception');
    viewerClient.emit('deleteMessage', {
      streamId,
      messageId: message.id,
    });
    await expect(viewerException).resolves.toEqual(
      expect.objectContaining({
        status: 'error',
        message: "You don't have permission to delete messages",
      }),
    );

    const deletions = clients.map((client) =>
      waitForEvent<DeletedMessage>(client, 'messageDeleted'),
    );
    const deletionAck = emitWithAck<DeletedMessage>(
      moderatorClient,
      'deleteMessage',
      {
        streamId,
        messageId: message.id,
      },
    );
    const [acknowledgedDeletion, ...broadcastDeletions] = await Promise.all([
      deletionAck,
      ...deletions,
    ]);

    expect(acknowledgedDeletion).toEqual({
      messageId: message.id,
      deletedBy: 'moderator',
    });
    expect(broadcastDeletions).toEqual(
      clients.map(() => ({
        messageId: message.id,
        deletedBy: 'moderator',
      })),
    );

    const secondMessages = clients.map((client) =>
      waitForEvent<ChatMessage>(client, 'message'),
    );
    ownerClient.emit('sendMessage', {
      streamId,
      content: 'second message to delete',
    });
    const [secondMessage] = await Promise.all(secondMessages);

    const ownerDeletions = clients.map((client) =>
      waitForEvent<DeletedMessage>(client, 'messageDeleted'),
    );
    const ownerDeletionAck = emitWithAck<DeletedMessage>(
      ownerClient,
      'deleteMessage',
      {
        streamId,
        messageId: secondMessage.id,
      },
    );
    const [acknowledgedOwnerDeletion, ...ownerBroadcastDeletions] =
      await Promise.all([ownerDeletionAck, ...ownerDeletions]);

    expect(acknowledgedOwnerDeletion).toEqual({
      messageId: secondMessage.id,
      deletedBy: 'owner',
    });
    expect(ownerBroadcastDeletions).toEqual(
      clients.map(() => ({
        messageId: secondMessage.id,
        deletedBy: 'owner',
      })),
    );
  });

  it('revokes moderator powers immediately without requiring a rejoin', async () => {
    await grantModerator();
    const ownerClient = await connectClient(owner.cookies);
    const moderatorClient = await connectClient(moderator.cookies);
    await joinRoom(ownerClient, streamId);
    await joinRoom(moderatorClient, streamId);

    const message = await emitMessage(ownerClient, 'message to protect');
    await revokeModerator();

    const exception = waitForEvent<unknown>(moderatorClient, 'exception');
    moderatorClient.emit('deleteMessage', {
      streamId,
      messageId: message.id,
    });

    await expect(exception).resolves.toBeDefined();
  });

  it('refreshes identity immediately and never sends email in message payload', async () => {
    const client = await connectClient(owner.cookies);
    await joinRoom(client, streamId);

    const updatedUsername = `updated_${owner.id}`;
    const updatedColor = '#43AA8B';
    await db.user.update({
      where: { id: owner.id },
      data: { username: updatedUsername, color: updatedColor },
    });

    const message = await emitMessage(client, 'identity refresh');
    expect(message).toEqual(
      expect.objectContaining({
        userId: owner.id,
        username: updatedUsername,
        color: updatedColor,
      }),
    );
    expect(message).not.toHaveProperty('email');
  });

  async function grantModerator() {
    await db.streamModerator.upsert({
      where: { streamId_userId: { streamId, userId: moderator.id } },
      update: {},
      create: { streamId, userId: moderator.id },
    });
  }

  async function revokeModerator() {
    await db.streamModerator.deleteMany({
      where: { streamId, userId: moderator.id },
    });
  }

  async function connectClient(cookies?: string[]): Promise<Socket> {
    const socket = io(`${appUrl}/chat`, {
      transports: ['websocket'],
      ...(cookies ? { extraHeaders: { Cookie: cookies.join('; ') } } : {}),
    });

    await new Promise<void>((resolve, reject) => {
      socket.once('connect', () => resolve());
      socket.once('connect_error', reject);
    });
    sockets.push(socket);
    return socket;
  }

  async function joinRoom(socket: Socket, roomId: string): Promise<void> {
    await emitWithAck<{ joined: boolean }>(socket, 'joinRoom', {
      streamId: roomId,
    });
  }

  function emitMessage(socket: Socket, content: string) {
    const message = waitForEvent<ChatMessage>(socket, 'message');
    socket.emit('sendMessage', {
      streamId,
      content,
    });
    return message;
  }

  function emitWithAck<T>(
    socket: Socket,
    event: string,
    payload: unknown,
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      socket
        .timeout(1000)
        .emit(event, payload, (error: Error | null, response?: T) => {
          if (error) {
            reject(error);
            return;
          }
          resolve(response as T);
        });
    });
  }

  function waitForEvent<T>(
    socket: Socket,
    event: string,
    timeout = 1000,
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        socket.off(event, onEvent);
        reject(new Error('Timed out waiting for event'));
      }, timeout);
      const onEvent = (payload: T) => {
        clearTimeout(timer);
        resolve(payload);
      };

      socket.once(event, onEvent);
    });
  }
});
