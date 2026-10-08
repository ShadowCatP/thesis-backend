import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DbService } from '../db/db.service';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import { Readable } from 'stream';
import { Cron, CronExpression } from '@nestjs/schedule';
import { join } from 'path';
import { readdir, rm, rmdir, stat } from 'fs/promises';

export const RECORDING_RETENTION_MS = 15 * 60 * 1000;

type StatusChange = { streamId: string; isLive: boolean };
type PlaybackSegment = { start: string; duration: number };

@Injectable()
export class RecordingsService {
  private readonly logger = new Logger(RecordingsService.name);
  private readonly dir: string;
  private readonly playbackUrl: string;

  constructor(
    private db: DbService,
    private config: ConfigService,
  ) {
    this.dir = config.getOrThrow<string>('RECORDINGS_DIR');
    this.playbackUrl = config.getOrThrow<string>('MEDIAMTX_PLAYBACK_URL');
  }

  @OnEvent('stream.status-changed')
  async onStatusChanged(changes: StatusChange[]) {
    for (const { streamId, isLive } of changes) {
      if (isLive) {
        const existing = await this.db.streamRecording.findUnique({
          where: { streamId },
        });
        if (existing && !existing.endedAt) continue;

        if (existing?.endedAt) {
          await this.deleteFiles(streamId, existing.endedAt).catch(() => {});
        }

        await this.db.streamRecording.upsert({
          where: { streamId },
          create: { streamId, startedAt: new Date() },
          update: { startedAt: new Date(), endedAt: null },
        });
      } else {
        await this.db.streamRecording.updateMany({
          where: { streamId, endedAt: null },
          data: { endedAt: new Date() },
        });
      }
    }
  }

  async getForUser(userId: string) {
    const rec = await this.db.streamRecording.findFirst({
      where: { stream: { userId }, endedAt: { not: null } },
    });
    if (!rec?.endedAt) return null;

    const expiresAt = new Date(rec.endedAt.getTime() + RECORDING_RETENTION_MS);
    if (expiresAt <= new Date()) return null;

    return { ...rec, endedAt: rec.endedAt, expiresAt };
  }

  async openDownload(userId: string): Promise<Readable> {
    const rec = await this.getForUser(userId);
    if (!rec) throw new NotFoundException('No recording available');

    const listRes = await fetch(
      `${this.playbackUrl}/list?path=${encodeURIComponent(rec.streamId)}`,
    );
    if (!listRes.ok) throw new NotFoundException('No recording available');
    const segments = (await listRes.json()) as PlaybackSegment[];

    const from = rec.startedAt.getTime();
    const to = rec.endedAt.getTime();
    const inSession = segments
      .map((s) => {
        const start = Date.parse(s.start);
        return { raw: s.start, start, end: start + s.duration * 1000 };
      })
      .filter((s) => s.end > from && s.start < to)
      .sort((a, b) => a.start - b.start);

    if (inSession.length === 0) {
      throw new NotFoundException('No recording available');
    }

    const first = inSession[0];
    const last = inSession[inSession.length - 1];
    const durationSec = (last.end - first.start) / 1000;

    const params = new URLSearchParams({
      path: rec.streamId,
      start: first.raw,
      duration: String(durationSec),
      format: 'mp4',
    });
    const res = await fetch(`${this.playbackUrl}/get?${params}`);
    if (!res.ok || !res.body)
      throw new NotFoundException('Recording unavailable');

    return Readable.fromWeb(res.body as Parameters<typeof Readable.fromWeb>[0]);
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async purgeExpired() {
    const cutoff = new Date(Date.now() - RECORDING_RETENTION_MS);
    const expired = await this.db.streamRecording.findMany({
      where: { endedAt: { lt: cutoff } },
    });

    for (const rec of expired) {
      try {
        await this.deleteFiles(rec.streamId, rec.endedAt!);
        await this.db.streamRecording.delete({
          where: { streamId: rec.streamId },
        });
      } catch (err) {
        this.logger.warn(`Purge failed for ${rec.streamId}: ${err}`);
      }
    }
  }

  private async deleteFiles(streamId: string, endedAt: Date) {
    const dir = join(this.dir, streamId);
    let files: string[];
    try {
      files = await readdir(dir);
    } catch {
      return;
    }

    const limit = endedAt.getTime() + 5_000;
    for (const f of files) {
      const p = join(dir, f);
      if ((await stat(p)).mtimeMs <= limit) await rm(p, { force: true });
    }
    if ((await readdir(dir)).length === 0) await rmdir(dir).catch(() => {});
  }
}
