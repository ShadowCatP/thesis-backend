import { DbService } from '../src/db/db.service';
import { io, type Socket } from 'socket.io-client';
import {
  createE2eApp,
  createE2eUser,
  type E2eApp,
  type E2eUser,
} from './create-e2e-app';

describe('Chat gateway', () => {
  let app: E2eApp;
  let db: DbService;
  let user: E2eUser;
  let streamId: string;
  let appUrl: string;
  let sockets: Socket[] = [];

  beforeAll(async () => {
    app = await createE2eApp();
    await app.listen(0, '127.0.0.1');
    appUrl = await app.getUrl();

    user = await createE2eUser(app);
    db = app.get(DbService);
    const stream = await db.stream.create({
      data: {
        userId: user.id,
        streamKey: `chat-e2e-stream-${user.id}`,
      },
    });
    streamId = stream.id;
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
      if (user?.id) {
        await db.user.delete({ where: { id: user.id } });
      }
    } finally {
      await app.close();
    }
  });

  it('allows anonymous users to receive messages but not send them', async () => {
    const anonymousReceiver = await connectClient();
    const authenticatedSender = await connectClient(user.cookies);

    await joinRoom(anonymousReceiver);
    await joinRoom(authenticatedSender);

    const messagePromise = waitForMessage(anonymousReceiver);
    authenticatedSender.emit('sendMessage', {
      streamId,
      content: 'hello from authenticated user',
    });

    await expect(messagePromise).resolves.toEqual(
      expect.objectContaining({
        userId: user.id,
        username: user.username,
        content: 'hello from authenticated user',
        role: 'owner',
      }),
    );

    const anonymousSender = await connectClient();
    await joinRoom(anonymousSender);
    const unexpectedMessage = waitForMessage(anonymousReceiver, 100);
    anonymousSender.emit('sendMessage', {
      streamId,
      content: 'anonymous message',
    });

    await expect(unexpectedMessage).rejects.toThrow('Timed out');
  });

  it('allows authenticated users to send messages to room members', async () => {
    const receiver = await connectClient();
    const sender = await connectClient(user.cookies);

    await joinRoom(receiver);
    await joinRoom(sender);

    const messagePromise = waitForMessage(receiver);
    sender.emit('sendMessage', {
      streamId,
      content: 'authenticated message',
    });

    await expect(messagePromise).resolves.toEqual(
      expect.objectContaining({
        userId: user.id,
        username: user.username,
        content: 'authenticated message',
        role: 'owner',
      }),
    );
  });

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

  async function joinRoom(socket: Socket): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const ack = (error: Error | null, response?: { joined: boolean }) => {
        if (error) {
          reject(error);
          return;
        }
        if (!response?.joined) {
          reject(new Error('joinRoom did not acknowledge success'));
          return;
        }
        resolve();
      };

      socket.timeout(1000).emit('joinRoom', { streamId }, ack);
    });
  }

  function waitForMessage(socket: Socket, timeout = 1000): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        socket.off('message', onMessage);
        reject(new Error('Timed out waiting for message'));
      }, timeout);
      const onMessage = (message: unknown) => {
        clearTimeout(timer);
        resolve(message);
      };

      socket.once('message', onMessage);
    });
  }
});
