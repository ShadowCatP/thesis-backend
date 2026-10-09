import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DbService } from '../db/db.service';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AdminStreamingService } from './admin-streaming.service';
import type { MediaMtxPathResponse } from '../common/types/media-mtx.type';
import { RecordingsService } from '../recordings/recordings.service';

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private db: DbService,
    private adminStreamingService: AdminStreamingService,
    private events: EventEmitter2,
    private config: ConfigService,
    private recordingsService: RecordingsService,
  ) {}

  async banStream(streamId: string, reason?: string) {
    const stream = await this.db.stream.findUnique({
      where: { id: streamId },
      include: { user: { select: { isAdmin: true } } },
    });
    if (!stream) throw new NotFoundException('Stream not found');
    if (stream.user.isAdmin)
      throw new ForbiddenException('Cannot ban this user');
    if (stream.isBanned) return stream;

    const updated = await this.db.stream.update({
      where: { id: streamId },
      data: {
        isBanned: true,
        bannedAt: new Date(),
        banReason: reason ?? null,
        isLive: false,
      },
    });

    this.adminStreamingService.stopStream(streamId);

    await this.kickPublisher(streamId);
    await this.recordingsService.removeFinal(streamId);
    await this.db.streamRecording.deleteMany({ where: { streamId } });

    if (stream.isLive) {
      this.events.emit('stream.status-changed', [{ streamId, isLive: false }]);
    }

    return updated;
  }

  async unbanStream(streamId: string) {
    const stream = await this.db.stream.findUnique({ where: { id: streamId } });
    if (!stream) throw new NotFoundException('Stream not found');

    return this.db.stream.update({
      where: { id: streamId },
      data: { isBanned: false, bannedAt: null, banReason: null },
    });
  }

  private async kickPublisher(streamId: string) {
    const api =
      this.config.get<string>('MEDIAMTX_API_URL') ?? 'http://mediamtx:9997';
    try {
      const res = await fetch(
        `${api}/v3/paths/get/${encodeURIComponent(streamId)}`,
      );
      if (!res.ok) return;

      const path = (await res.json()) as MediaMtxPathResponse;
      const source = path.source;
      if (!source) return;

      const kickType = source.type.toLowerCase().replace('conn', 'conns');
      await fetch(`${api}/v3/${kickType}/kick/${source.id}`, {
        method: 'POST',
      });
    } catch (err) {
      this.logger.warn(`Failed to kick publisher for ${streamId}: ${err}`);
    }
  }
}
