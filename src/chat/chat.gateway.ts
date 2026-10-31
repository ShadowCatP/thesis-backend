import {
  ForbiddenException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WsException,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { parseCookie } from 'cookie';
import { Server, Socket } from 'socket.io';
import { ACCESS_COOKIE_NAME } from '../auth/auth.config';
import { JwtPayload } from '../auth/types/jwt-payload.type';
import { JoinRoomDto } from './dtos/join-room.dto';
import { SendMessageDto } from './dtos/send-message.dto';
import { ChatRole, ModerationService } from '../streams/moderation.service';
import { DeleteMessageDto } from './dtos/delete-message.dto';
import { randomUUID } from 'crypto';
import { OnEvent } from '@nestjs/event-emitter';
import { UsersService } from '../users/users.service';
import { DbService } from '../db/db.service';

interface ChatUser {
  id: string;
  username: string;
  color?: string;
}

interface AuthedSocket extends Socket {
  data: {
    user?: ChatUser;
    role?: ChatRole;
  };
}

interface ChatMessage {
  id: string;
  userId: string;
  username: string;
  role: ChatRole;
  content: string;
  sentAt: string;
}

@WebSocketGateway({
  namespace: '/chat',
  cors: {
    origin: process.env.FRONTEND_URL,
    credentials: true,
  },
})
export class ChatGateway implements OnGatewayConnection {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(ChatGateway.name);

  constructor(
    private jwtService: JwtService,
    private configService: ConfigService,
    private moderationService: ModerationService,
    private usersService: UsersService,
    private db: DbService,
  ) {}

  handleConnection(client: AuthedSocket) {
    try {
      const cookieHeader = client.handshake.headers.cookie;
      if (!cookieHeader) return;

      const cookies = parseCookie(cookieHeader);
      const token = cookies[ACCESS_COOKIE_NAME];
      if (!token) return;

      const payload = this.jwtService.verify<JwtPayload>(token, {
        secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });

      client.data.user = { id: payload.sub, username: payload.username };
    } catch {
      this.logger.error(`Socket ${client.id} connected without a valid reason`);
    }
  }

  @SubscribeMessage('joinRoom')
  async handleJoinRoom(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() dto: JoinRoomDto,
  ) {
    const stream = await this.db.stream.findUnique({
      where: { id: dto.streamId },
      select: { isBanned: true },
    });
    if (!stream || stream.isBanned) {
      throw new ForbiddenException('Cannot join this stream');
    }

    await client.join(dto.streamId);

    const userId = client.data.user?.id;
    const [role, identity] = await Promise.all([
      this.moderationService.getRole(dto.streamId, userId),
      userId
        ? this.usersService.getChatIdentity(userId)
        : Promise.resolve(null),
    ]);

    client.data.role = role;
    if (identity && client.data.user) {
      client.data.user = {
        ...client.data.user,
        username: identity.username,
        color: identity.color,
      };
    }

    return { joined: true };
  }

  @SubscribeMessage('leaveRoom')
  async handleLeaveRoom(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() dto: JoinRoomDto,
  ) {
    await client.leave(dto.streamId);
  }

  @SubscribeMessage('sendMessage')
  async handleMessage(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() dto: SendMessageDto,
  ) {
    const user = client.data.user;
    if (!user) throw new UnauthorizedException('Must be logged in to chat');

    const [role, identity] = await Promise.all([
      this.moderationService.getRole(dto.streamId, user.id),
      this.usersService.getChatIdentity(user.id),
    ]);
    client.data.role = role;
    const currentUser = identity
      ? { ...user, username: identity.username, color: identity.color }
      : user;
    client.data.user = currentUser;

    this.server.to(dto.streamId).emit('message', {
      id: randomUUID(),
      userId: currentUser.id,
      username: currentUser.username,
      color: currentUser.color,
      role,
      content: dto.content,
      sentAt: new Date().toISOString(),
    });
  }

  @SubscribeMessage('deleteMessage')
  async handleDeleteMessage(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() dto: DeleteMessageDto,
  ) {
    const role = await this.moderationService.getRole(
      dto.streamId,
      client.data.user?.id,
    );
    client.data.role = role;

    if (role !== 'owner' && role !== 'moderator') {
      throw new WsException("You don't have permission to delete messages");
    }

    const deletion = {
      messageId: dto.messageId,
      deletedBy: role,
    };

    this.server.to(dto.streamId).emit('messageDeleted', deletion);
    return deletion;
  }

  @OnEvent('chat.debug-message')
  handleDebugMessage({
    streamId,
    message,
  }: {
    streamId: string;
    message: ChatMessage;
  }) {
    this.server.to(streamId).emit('message', message);
  }
}
