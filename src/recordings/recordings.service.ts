import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DbService } from '../db/db.service';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import { Readable } from 'stream';
import { Cron, CronExpression } from '@nestjs/schedule';
import { join, resolve } from 'path';
import { mkdir, readdir, rename, rm, rmdir, stat } from 'fs/promises';
import { promisify } from 'util';
import { execFile } from 'child_process';

const run = promisify(execFile);

export const RECORDING_RETENTION_MS = 15 * 60 * 1000;
export const RECORDING_MAX_MS = 4 * 60 * 60 * 1000;
const GRACE_MS = 2 * 60 * 1000;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
type StatusChange = { streamId: string; isLive: boolean };
type PlaybackSegment = { start: string; duration: number };

@Injectable()
export class RecordingsService {
  private readonly logger = new Logger(RecordingsService.name);
  private readonly dir: string;
  private readonly playbackUrl: string;
  private readonly finalizing = new Set<string>();

  constructor(
    private db: DbService,
    private config: ConfigService,
  ) {
    this.dir = config.getOrThrow<string>('RECORDINGS_DIR');
    this.playbackUrl = config.getOrThrow<string>('MEDIAMTX_PLAYBACK_URL');
  }

  videoPath(streamId: string) {
    return resolve(join(this.dir, `${streamId}.mp4`));
  }

  @OnEvent('stream.status-changed')
  async onStatusChanged(changes: StatusChange[]) {
    for (const { streamId, isLive } of changes) {
      if (isLive) {
        const existing = await this.db.streamRecording.findUnique({
          where: { streamId },
        });
        if (existing && !existing.endedAt) continue;

        if (
          existing?.endedAt &&
          !existing.finalizedAt &&
          Date.now() - existing.endedAt.getTime() < GRACE_MS
        ) {
          await this.db.streamRecording.update({
            where: { streamId },
            data: { endedAt: null },
          });
          continue;
        }

        if (existing) await this.removeFinal(streamId, existing.endedAt!);

        await this.db.streamRecording.upsert({
          where: { streamId },
          create: { streamId, startedAt: new Date() },
          update: {
            startedAt: new Date(),
            endedAt: null,
            finalizedAt: null,
            durationSec: null,
          },
        });
      } else {
        await this.db.streamRecording.updateMany({
          where: { streamId, endedAt: null },
          data: { endedAt: new Date() },
        });
      }
    }
  }

  async getForStream(streamId: string) {
    const rec = await this.db.streamRecording.findFirst({
      where: {
        streamId,
        finalizedAt: { not: null },
        stream: { isBanned: false },
      },
    });
    return rec?.endedAt ? { ...rec, endedAt: rec.endedAt } : null;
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
  async tick() {
    await this.trimOpenSessions().catch((e) => this.logger.warn(`trim: ${e}`));
    await this.finalizePending().catch((e) =>
      this.logger.warn(`finalize: ${e}`),
    );
    await this.purgeOld().catch((e) => this.logger.warn(`purge: ${e}`));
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

  private async trimOpenSessions() {
    const open = await this.db.streamRecording.findMany({
      where: { endedAt: null },
      select: { streamId: true },
    });
    for (const { streamId } of open) {
      const dir = join(this.dir, streamId);
      const files = await readdir(dir).catch(() => [] as string[]);
      const segs = files
        .map((f) => ({ f, start: parseInt(f, 10) * 1000 }))
        .filter((s) => Number.isFinite(s.start))
        .sort((a, b) => a.start - b.start);
      if (!segs.length) continue;

      const cutoff = segs[0].start + RECORDING_MAX_MS - 60_000;
      for (const s of segs) {
        if (s.start >= cutoff) await rm(join(dir, s.f), { force: true });
      }
    }
  }

  private async finalizePending() {
    const ready = await this.db.streamRecording.findMany({
      where: {
        finalizedAt: null,
        endedAt: { lt: new Date(Date.now() - GRACE_MS) },
      },
    });
    for (const rec of ready) {
      if (this.finalizing.has(rec.streamId)) continue;
      this.finalizing.add(rec.streamId);
      try {
        await this.finalize(rec.streamId, rec.endedAt!, rec.startedAt);
      } catch (err) {
        this.logger.warn(`Finalize failed for ${rec.streamId}: ${err}`);
      } finally {
        this.finalizing.delete(rec.streamId);
      }
    }
  }

  private async finalize(streamId: string, endedAt: Date, startedAt: Date) {
    const listRes = await fetch(
      `${this.playbackUrl}/list?path=${encodeURIComponent(streamId)}`,
    );
    const segments = listRes.ok
      ? ((await listRes.json()) as PlaybackSegment[])
      : [];

    const inSession = segments
      .map((s) => {
        const start = Date.parse(s.start);
        return { raw: s.start, start, end: start + s.duration * 1000 };
      })
      .filter((s) => s.end > startedAt.getTime() && s.start < endedAt.getTime())
      .sort((a, b) => a.start - b.start);

    if (!inSession.length) {
      await this.db.streamRecording.deleteMany({
        where: { streamId, endedAt },
      });
      return;
    }

    const first = inSession[0];
    const last = inSession[inSession.length - 1];
    const durationSec =
      (Math.min(last.end, first.start + RECORDING_MAX_MS) - first.start) / 1000;

    const params = new URLSearchParams({
      path: streamId,
      start: first.raw,
      duration: String(durationSec),
      format: 'mp4',
    });

    await mkdir(this.dir, { recursive: true });
    const out = this.videoPath(streamId);
    const tmp = `${out}.tmp`;
    await rm(tmp, { force: true });

    await run(
      'ffmpeg',
      [
        '-y',
        '-v',
        'error',
        '-i',
        `${this.playbackUrl}/get?${params}`,
        '-c',
        'copy',
        '-movflags',
        '+faststart',
        '-f',
        'mp4',
        tmp,
      ],
      { timeout: 30 * 60 * 1000 },
    );
    await rename(tmp, out);

    const res = await this.db.streamRecording.updateMany({
      where: { streamId, endedAt },
      data: { finalizedAt: new Date(), durationSec: Math.round(durationSec) },
    });
    if (res.count === 0) {
      await rm(out, { force: true });
      return;
    }
    await this.deleteFiles(streamId, endedAt);
  }

  async removeFinal(streamId: string, endedAt = new Date()) {
    await rm(this.videoPath(streamId), { force: true });
    await this.deleteFiles(streamId, endedAt).catch(() => {});
  }

  private async purgeOld() {
    const old = await this.db.streamRecording.findMany({
      where: { endedAt: { lt: new Date(Date.now() - MAX_AGE_MS) } },
    });
    for (const rec of old) {
      await this.removeFinal(rec.streamId, rec.endedAt!);
      await this.db.streamRecording.delete({
        where: { streamId: rec.streamId },
      });
    }
  }
}
