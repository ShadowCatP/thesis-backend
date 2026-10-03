import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DbService } from '../db/db.service';
import { StorageService } from '../storage/storage.service';
import { ConfigService } from '@nestjs/config';
import { ChildProcess, spawn } from 'child_process';
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  renameSync,
  unlinkSync,
} from 'fs';
import { randomUUID } from 'crypto';
import { pipeline } from 'stream/promises';

const CACHE_DIR = '/tmp/debug-videos';

@Injectable()
export class AdminStreamingService {
  private readonly logger = new Logger(AdminStreamingService.name);
  private readonly activeProcesses = new Map<string, ChildProcess>();

  constructor(
    private configService: ConfigService,
    private db: DbService,
    private storageService: StorageService,
  ) {
    if (!existsSync(CACHE_DIR)) mkdirSync(CACHE_DIR, { recursive: true });
  }

  private get mediaMtxRtmpUrl() {
    return this.configService.getOrThrow<string>('MEDIAMTX_RTMP_URL');
  }

  async uploadVideo(name: string, file: Express.Multer.File) {
    const id = randomUUID();
    const ext = file.originalname.split('.').pop() ?? 'mp4';
    const key = await this.storageService.uploadDebugVideo(
      id,
      file.buffer,
      file.mimetype,
      ext,
    );
    return this.db.debugVideo.create({ data: { id, name, storageKey: key } });
  }

  listVideos() {
    return this.db.debugVideo.findMany({ orderBy: { createdAt: 'desc' } });
  }

  async startLoopStream(
    videoId: string,
    targetStreamId: string,
    categoryId?: string,
  ) {
    this.stopStream(targetStreamId);

    const targetStream = await this.db.stream.findUnique({
      where: { id: targetStreamId },
    });
    if (!targetStream) throw new NotFoundException('Stream not found');

    if (categoryId) {
      const category = await this.db.streamCategory.findUnique({
        where: { id: categoryId },
      });
      if (!category) throw new NotFoundException('Category not found');

      await this.db.stream.update({
        where: { id: targetStreamId },
        data: { categoryId },
      });
    }

    const videoPath = await this.getCachedVideoPath(videoId);
    const rtmpUrl = `${this.mediaMtxRtmpUrl}/${targetStream.id}?token=${targetStream.streamKey}`;

    const ffmpeg = spawn('ffmpeg', [
      '-re',
      '-stream_loop',
      '-1',
      '-i',
      videoPath,
      '-c',
      'copy',
      '-f',
      'flv',
      rtmpUrl,
    ]);

    ffmpeg.on('close', (code) => {
      this.logger.log(
        `Debug loop stream for ${targetStreamId} exited with code ${code}`,
      );
      if (this.activeProcesses.get(targetStreamId) === ffmpeg) {
        this.activeProcesses.delete(targetStreamId);
      }
    });

    this.activeProcesses.set(targetStreamId, ffmpeg);
  }

  stopStream(streamId: string) {
    const proc = this.activeProcesses.get(streamId);
    if (proc) {
      proc.stdin?.write('q\n');

      setTimeout(() => {
        if (proc.exitCode === null && proc.signalCode === null) {
          proc.kill('SIGTERM');
        }
      }, 1_000);
    }
  }

  getStreams() {
    return this.db.stream.findMany({ include: { user: true } });
  }

  private async getCachedVideoPath(videoId: string): Promise<string> {
    const video = await this.db.debugVideo.findUnique({
      where: { id: videoId },
    });
    if (!video) throw new NotFoundException('Video not found');

    const localPath = `${CACHE_DIR}/${video.storageKey}`;
    if (existsSync(localPath)) return localPath;

    const tmpPath = `${localPath}.tmp-${randomUUID()}`;
    try {
      const stream = await this.storageService.downloadDebugVideo(
        video.storageKey,
      );
      await pipeline(stream, createWriteStream(tmpPath));
      renameSync(tmpPath, localPath);
    } catch (err) {
      if (existsSync(tmpPath)) unlinkSync(tmpPath);
      throw err;
    }

    return localPath;
  }
}
