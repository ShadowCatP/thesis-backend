import { OnEvent } from '@nestjs/event-emitter';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { ViewerHeartbeatDto } from './dtos/viewer-heartbeat.dto';
import { ViewerService } from './viewer.service';

const GLOBAL_ROOM = 'streams:all';

interface StreamStatusUpdate {
  streamId: string;
  isLive: boolean;
}

interface ViewerSocket extends Socket {
  data: {
    viewerSessions: Set<string>;
  };
}

@WebSocketGateway({
  namespace: '/streams',
  cors: {
    origin: process.env.FRONTEND_URL,
    credentials: true,
  },
})
export class StreamsGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: Server;

  constructor(private viewerService: ViewerService) {}

  async handleConnection(client: ViewerSocket) {
    client.data.viewerSessions = new Set();
    await client.join(GLOBAL_ROOM);
  }

  @SubscribeMessage('heartbeat')
  handleHeartbeat(
    @ConnectedSocket() client: ViewerSocket,
    @MessageBody() dto: ViewerHeartbeatDto,
  ) {
    this.viewerService.heartbeat(dto.streamId, dto.sessionId, client.id);
    client.data.viewerSessions.add(
      this.sessionKey(dto.streamId, dto.sessionId),
    );
  }

  @SubscribeMessage('viewerDisconnect')
  handleViewerDisconnect(
    @ConnectedSocket() client: ViewerSocket,
    @MessageBody() dto: ViewerHeartbeatDto,
  ) {
    this.removeViewer(client, dto.streamId, dto.sessionId);
  }

  handleDisconnect(client: ViewerSocket) {
    for (const key of client.data.viewerSessions ?? []) {
      const [streamId, sessionId] = key.split(':');
      this.viewerService.disconnect(streamId, sessionId, client.id);
    }
  }

  @OnEvent('stream.status-changed')
  handleStreamStatusUpdate(update: StreamStatusUpdate[]) {
    this.server.to(GLOBAL_ROOM).emit('stream:update', update);
  }

  private removeViewer(
    client: ViewerSocket,
    streamId: string,
    sessionId: string,
  ) {
    this.viewerService.disconnect(streamId, sessionId, client.id);
    client.data.viewerSessions.delete(this.sessionKey(streamId, sessionId));
  }

  private sessionKey(streamId: string, sessionId: string) {
    return `${streamId}:${sessionId}`;
  }
}
