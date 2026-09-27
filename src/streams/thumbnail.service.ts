import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DbService } from '../db/db.service';
import { StorageService } from '../storage/storage.service';
import { Cron, CronExpression } from '@nestjs/schedule';
import { spawn } from 'child_process';

const CAPTURE_TIMEOUT_MS = 10_000;

@Injectable()
export class ThumbnailService {
  private readonly logger = new Logger(ThumbnailService.name);
  private isCapturing = false;

  constructor(
    private configService: ConfigService,
    private db: DbService,
    private storageService: StorageService,
  ) {}

  private get mediaMtxHlsUrl() {
    return this.configService.getOrThrow<string>('MEDIAMTX_HLS_URL');
  }

  @Cron(CronExpression.EVERY_30_SECONDS)
  async captureThumbnails() {
    if (this.isCapturing) return;
    this.isCapturing = true;

    try {
      const liveStreams = await this.db.stream.findMany({
        where: { isLive: true },
        select: { id: true },
      });

      for (const { id } of liveStreams) {
        await this.captureOne(id).catch((err) => {
          this.logger.warn(`Thumbnail capture failed for ${id}: ${err}`);
        });
      }
    } finally {
      this.isCapturing = false;
    }
  }

  private async captureOne(streamId: string) {
    const hlsUrl = `${this.mediaMtxHlsUrl.replace(/\/$/, '')}/${streamId}/index.m3u8`;
    const frame = await this.captureFrame(hlsUrl);
    const key = await this.storageService.uploadThumbnailImage(streamId, frame);

    const thumbnailUrl = `${this.storageService.getThumbnailImageUrl(key)}`;

    await this.db.stream.update({
      where: { id: streamId },
      data: { thumbnailUrl },
    });
  }

  private async captureFrame(hlsUrl: string): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const ffmpeg = spawn('ffmpeg', [
        '-y',
        '-loglevel',
        'error',
        '-i',
        hlsUrl,
        '-frames:v',
        '1',
        '-q:v',
        '4',
        '-f',
        'image2',
        'pipe:1',
      ]);

      const chunks: Buffer[] = [];
      let stderr = '';

      const timeout = setTimeout(() => {
        ffmpeg.kill('SIGKILL');
        reject(new Error('ffmpeg timed out'));
      }, CAPTURE_TIMEOUT_MS);

      ffmpeg.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
      ffmpeg.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString();
      });

      ffmpeg.on('error', (err) => {
        clearTimeout(timeout);
        reject(err);
      });

      ffmpeg.on('close', (code) => {
        clearTimeout(timeout);
        if (code === 0 && chunks.length > 0) {
          resolve(Buffer.concat(chunks));
        } else {
          reject(new Error(`ffmpeg exited with code ${code}: ${stderr}`));
        }
      });
    });
  }
}
