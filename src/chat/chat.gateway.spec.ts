import {
  ForbiddenException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Server } from 'socket.io';
import { WsException } from '@nestjs/websockets';
import { ACCESS_COOKIE_NAME } from '../auth/auth.config';
import { ChatGateway } from './chat.gateway';
import { ModerationService } from '../streams/moderation.service';
import { UsersService } from '../users/users.service';
import { DbService } from '../db/db.service';

describe('ChatGateway', () => {
  let gateway: ChatGateway;
  let jwtService: Pick<JwtService, 'verify'>;
  let configService: Pick<ConfigService, 'getOrThrow'>;
  let dbService: Pick<DbService, 'stream'>;
  let moderationService: Pick<ModerationService, 'getRole'>;
  let usersService: Pick<UsersService, 'getChatIdentity'>;
  let server: { to: jest.Mock };

  const createClient = () =>
    ({
      id: 'socket-1',
      handshake: { headers: {} },
      join: jest.fn(),
      leave: jest.fn(),
      data: {},
    }) as unknown as Parameters<ChatGateway['handleMessage']>[0];

  beforeEach(() => {
    jest.clearAllMocks();
    jwtService = { verify: jest.fn() };
    configService = { getOrThrow: jest.fn().mockReturnValue('access-secret') };
    moderationService = { getRole: jest.fn().mockResolvedValue('viewer') };
    usersService = {
      getChatIdentity: jest
        .fn()
        .mockResolvedValue({ username: 'test', color: '#F94144' }),
    };
    dbService = {
      stream: {
        findUnique: jest.fn().mockResolvedValue({ isBanned: false }),
      },
    } as unknown as Pick<DbService, 'stream'>;
    server = { to: jest.fn().mockReturnValue({ emit: jest.fn() }) };

    gateway = new ChatGateway(
      jwtService as JwtService,
      configService as ConfigService,
      moderationService as ModerationService,
      usersService as UsersService,
      dbService as DbService,
    );
    gateway.server = server as unknown as Server;
  });

  it('is defined', () => {
    expect(gateway).toBeDefined();
  });

  describe('handleConnection', () => {
    it('authenticates client from access cookie', () => {
      const client = createClient();
      client.handshake.headers.cookie = `${ACCESS_COOKIE_NAME}=token`;
      (jwtService.verify as jest.Mock).mockReturnValue({
        sub: 'user-1',
        username: 'alice',
      });

      gateway.handleConnection(client);

      expect(jwtService.verify).toHaveBeenCalledWith('token', {
        secret: 'access-secret',
      });
      expect(client.data.user).toEqual({ id: 'user-1', username: 'alice' });
    });

    it('leaves unauthenticated client without user data', () => {
      const client = createClient();

      gateway.handleConnection(client);

      expect(jwtService.verify).not.toHaveBeenCalled();
      expect(client.data.user).toBeUndefined();
    });

    it('rejects banned streams before joining room', async () => {
      const client = createClient();
      (dbService.stream.findUnique as jest.Mock).mockResolvedValue({
        isBanned: true,
      });

      await expect(
        gateway.handleJoinRoom(client, { streamId: 'stream-1' }),
      ).rejects.toThrow(ForbiddenException);
      expect(client.join).not.toHaveBeenCalled();
    });

    it('does not throw for invalid token', () => {
      const client = createClient();
      client.handshake.headers.cookie = `${ACCESS_COOKIE_NAME}=invalid`;
      (jwtService.verify as jest.Mock).mockImplementation(() => {
        throw new Error('invalid token');
      });
      const loggerErrorSpy = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation();

      try {
        expect(() => gateway.handleConnection(client)).not.toThrow();
        expect(client.data.user).toBeUndefined();
        expect(loggerErrorSpy).toHaveBeenCalledWith(
          'Socket socket-1 connected without a valid reason',
        );
      } finally {
        loggerErrorSpy.mockRestore();
      }
    });
  });

  describe('room membership', () => {
    it('joins room and stores client role', async () => {
      const client = createClient();
      client.data.user = { id: 'user-1', username: 'alice' };
      (moderationService.getRole as jest.Mock).mockResolvedValue('moderator');

      await gateway.handleJoinRoom(client, { streamId: 'stream-1' });

      expect(client.join).toHaveBeenCalledWith('stream-1');
      expect(moderationService.getRole).toHaveBeenCalledWith(
        'stream-1',
        'user-1',
      );
      expect(client.data.role).toBe('moderator');
    });

    it('leaves room', async () => {
      const client = createClient();

      await gateway.handleLeaveRoom(client, { streamId: 'stream-1' });

      expect(client.leave).toHaveBeenCalledWith('stream-1');
    });
  });

  describe('handleMessage', () => {
    it('rejects unauthenticated sender', async () => {
      const client = createClient();

      await expect(
        gateway.handleMessage(client, {
          streamId: 'stream-1',
          content: 'hello',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('broadcasts message with current sender identity and role', async () => {
      const client = createClient();
      client.data.user = { id: 'user-1', username: 'alice' };
      const room = { emit: jest.fn() };
      server.to.mockReturnValue(room);
      (moderationService.getRole as jest.Mock).mockResolvedValue('moderator');
      (usersService.getChatIdentity as jest.Mock).mockResolvedValue({
        username: 'updated-alice',
        color: '#43AA8B',
      });

      await gateway.handleMessage(client, {
        streamId: 'stream-1',
        content: 'hello',
      });

      expect(server.to).toHaveBeenCalledWith('stream-1');
      expect(room.emit).toHaveBeenCalledWith(
        'message',
        expect.objectContaining({
          userId: 'user-1',
          username: 'updated-alice',
          color: '#43AA8B',
          role: 'moderator',
          content: 'hello',
        }),
      );
    });
  });

  describe('handleDeleteMessage', () => {
    it('rejects viewer role', async () => {
      const client = createClient();
      (moderationService.getRole as jest.Mock).mockResolvedValue('viewer');

      await expect(
        gateway.handleDeleteMessage(client, {
          streamId: 'stream-1',
          messageId: 'message-1',
        }),
      ).rejects.toThrow(WsException);
    });

    it.each(['owner', 'moderator'] as const)(
      'broadcasts deletion for %s role',
      async (role) => {
        const client = createClient();
        client.data.user = { id: 'user-1', username: 'alice' };
        const room = { emit: jest.fn() };
        server.to.mockReturnValue(room);
        (moderationService.getRole as jest.Mock).mockResolvedValue(role);

        await expect(
          gateway.handleDeleteMessage(client, {
            streamId: 'stream-1',
            messageId: 'message-1',
          }),
        ).resolves.toEqual({ messageId: 'message-1', deletedBy: role });

        expect(room.emit).toHaveBeenCalledWith('messageDeleted', {
          messageId: 'message-1',
          deletedBy: role,
        });
      },
    );
  });
});
