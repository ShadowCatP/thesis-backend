import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { DbService } from '../db/db.service';
import { Cron, CronExpression } from '@nestjs/schedule';

interface MediaMtxPathsListResponse {
  items: { name: string; ready: boolean }[];
}

const MEDIAMTX_API_URL = process.env.MEDIAMTX_API_URL;
const MEDIAMTX_HLS_URL = process.env.MEDIAMTX_HLS_URL;
const MIN_HLS_SEGMENTS = 2;

@Injectable()
export class StreamReconcilerService implements OnModuleInit {
  private readonly logger = new Logger(StreamReconcilerService.name);

  constructor(private db: DbService) {}

  onModuleInit() {
    void this.reconcile();
  }

  @Cron(CronExpression.EVERY_5_SECONDS)
  async reconcile() {
    let readyIds: string[];

    try {
      const res = await fetch(`${MEDIAMTX_API_URL}/v3/paths/list`);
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

    const liveIds = (
      await Promise.all(
        readyIds.map(async (id) =>
          (await this.hasEnoughHlsSegments(id)) ? id : null,
        ),
      )
    ).filter((id): id is string => id !== null);

    await this.db.stream.updateMany({
      where: { id: { in: liveIds }, isLive: false },
      data: { isLive: true },
    });

    await this.db.stream.updateMany({
      where: { id: { notIn: liveIds }, isLive: true },
      data: { isLive: false },
    });
  }

  private async hasEnoughHlsSegments(streamId: string): Promise<boolean> {
    if (!MEDIAMTX_HLS_URL) return false;

    const playlistUrl = `${MEDIAMTX_HLS_URL.replace(/\/$/, '')}/${streamId}/index.m3u8`;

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
