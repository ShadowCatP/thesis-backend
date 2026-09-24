import { OnEvent } from '@nestjs/event-emitter';
import {
  OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

const GLOBAL_ROOM = 'streams:all';

interface StreamStatusUpdate {
  streamId: string;
  isLive: boolean;
}

@WebSocketGateway({
  namespace: '/streams',
  cors: {
    origin: process.env.FRONTEND_URL,
    credentials: true,
  },
})
export class StreamsGateway implements OnGatewayConnection {
  @WebSocketServer()
  server!: Server;

  async handleConnection(client: Socket) {
    await client.join(GLOBAL_ROOM);
  }

  @OnEvent('stream.status-changed')
  handleStreamStatusUpdate(update: StreamStatusUpdate[]) {
    this.server.to(GLOBAL_ROOM).emit('stream:update', update);
  }
}
