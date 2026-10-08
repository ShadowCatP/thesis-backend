import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { DbService } from '../db/db.service';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import type { MediaMtxPathsListResponse } from '../common/types/media-mtx.type';

const MIN_HLS_SEGMENTS = 2;

@Injectable()
export class StreamReconcilerService implements OnModuleInit {
  private readonly logger = new Logger(StreamReconcilerService.name);
  private isReconciling = false;

  constructor(
    private db: DbService,
    private eventEmitter: EventEmitter2,
    private configService: ConfigService,
  ) {}

  private get mediaMtxApiUrl() {
    return this.configService.getOrThrow<string>('MEDIAMTX_API_URL');
  }

  private get mediaMtxHlsUrl() {
    return this.configService.getOrThrow<string>('MEDIAMTX_HLS_URL');
  }

  onModuleInit() {
    void this.reconcile();
  }

  @Cron(CronExpression.EVERY_5_SECONDS)
  async reconcile() {
    if (this.isReconciling) return;
    this.isReconciling = true;

    try {
      let readyIds: string[];
      try {
        const res = await fetch(`${this.mediaMtxApiUrl}/v3/paths/list`);
        if (!res.ok) {
          throw new Error(`Mediamtx api responded with ${res.status}`);
        }

        const data = (await res.json()) as MediaMtxPathsListResponse;
        readyIds = data.items
          .filter((item) => item.ready)
          .map((item) => item.name);
      } catch (err) {
        this.logger.warn(`Stream reconciliation failed ${err}`);
        return;
      }

      const allStreams = await this.db.stream.findMany({
        select: { id: true, isLive: true, isBanned: true },
      });
      const bannedIds = new Set(
        allStreams
          .filter((stream) => stream.isBanned)
          .map((stream) => stream.id),
      );

      const liveIds = new Set(
        (
          await Promise.all(
            readyIds.map(async (id) =>
              !bannedIds.has(id) && (await this.hasEnoughHlsSegments(id))
                ? id
                : null,
            ),
          )
        ).filter((id): id is string => id !== null),
      );

      const toGoLive = allStreams.filter(
        (s) => !s.isBanned && !s.isLive && liveIds.has(s.id),
      );
      const toGoOffline = allStreams.filter(
        (s) => s.isLive && (s.isBanned || !liveIds.has(s.id)),
      );

      if (toGoLive.length > 0) {
        await this.db.stream.updateMany({
          where: { id: { in: toGoLive.map((s) => s.id) } },
          data: { isLive: true },
        });
      }

      if (toGoOffline.length > 0) {
        await this.db.stream.updateMany({
          where: { id: { in: toGoOffline.map((s) => s.id) } },
          data: { isLive: false },
        });
      }

      const changes = [
        ...toGoLive.map((s) => ({ streamId: s.id, isLive: true })),
        ...toGoOffline.map((s) => ({ streamId: s.id, isLive: false })),
      ];

      if (changes.length > 0) {
        this.eventEmitter.emit('stream.status-changed', changes);
      }
    } finally {
      this.isReconciling = false;
    }
  }

  private async hasEnoughHlsSegments(streamId: string): Promise<boolean> {
    if (!this.mediaMtxHlsUrl) return false;

    const playlistUrl = `${this.mediaMtxHlsUrl.replace(/\/$/, '')}/${streamId}/index.m3u8`;

    try {
      const masterPlaylist = await this.fetchPlaylist(playlistUrl);
      const variantUri = masterPlaylist
        .split('\n')
        .map((line) => line.trim())
        .find(
          (line, index, lines) =>
            index > 0 &&
            lines[index - 1].startsWith('#EXT-X-STREAM-INF:') &&
            line.length > 0 &&
            !line.startsWith('#'),
        );

      const playlist = variantUri
        ? await this.fetchPlaylist(new URL(variantUri, playlistUrl).toString())
        : masterPlaylist;

      let segmentCount = 0;
      let waitingForSegment = false;

      for (const line of playlist.split('\n')) {
        const trimmed = line.trim();
        if (trimmed.startsWith('#EXTINF:')) {
          waitingForSegment = true;
        } else if (waitingForSegment && trimmed && !trimmed.startsWith('#')) {
          segmentCount += 1;
          waitingForSegment = false;
          if (segmentCount >= MIN_HLS_SEGMENTS) return true;
        }
      }
    } catch {
      return false;
    }

    return false;
  }

  private async fetchPlaylist(url: string): Promise<string> {
    const res = await fetch(url, { signal: AbortSignal.timeout(900) });
    if (!res.ok) throw new Error(`HLS playlist responded with ${res.status}`);
    return res.text();
  }
}
