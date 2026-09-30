import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DbService } from '../db/db.service';
import { StorageService } from '../storage/storage.service';
import { ConfigService } from '@nestjs/config';
import { ChildProcess, spawn } from 'child_process';
import { createWriteStream, existsSync, mkdirSync } from 'fs';
import { randomUUID } from 'crypto';
import { pipeline } from 'stream';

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

  async startLoopStream(videoId: string, targetStreamId: string) {
    this.stopStream(targetStreamId);

    const targetStream = await this.db.stream.findUnique({
      where: { id: targetStreamId },
    });
    if (!targetStream) throw new NotFoundException('Stream not found');

    const videoPath = await this.getCachedVideoPath(videoId);
    const rtmpUrl = `${this.mediaMtxRtmpUrl}/${targetStream.id}?token=${targetStream.streamKey}`;

    // -c copy: no re-encoding. The Pi cannot transcode in real time, so
    // uploaded test videos MUST already be H.264/AAC in an MP4 container,
    // or this fails immediately. -re paces the file at its real playback
    // speed — without it ffmpeg blasts the whole loop as fast as disk I/O allows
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

    ffmpeg.stderr.on('data', (chunk: Buffer) => {
      this.logger.debug(`ffmpeg[${targetStreamId}]: ${chunk.toString()}`);
    });

    ffmpeg.on('close', (code) => {
      this.logger.log(
        `Debug loop stream for ${targetStreamId} exited with code ${code}`,
      );
      this.activeProcesses.delete(targetStreamId);
    });

    this.activeProcesses.set(targetStreamId, ffmpeg);
  }

  stopStream(streamId: string) {
    const proc = this.activeProcesses.get(streamId);
    if (proc) {
      proc.kill('SIGTERM');
      this.activeProcesses.delete(streamId);
    }
  }

  private async getCachedVideoPath(videoId: string) {
    const video = await this.db.debugVideo.findUnique({
      where: { id: videoId },
    });
    if (!video) throw new NotFoundException('Video not found');

    const localPath = `${CACHE_DIR}/${video.storageKey}`;
    if (existsSync(localPath)) return localPath;

    const stream = await this.storageService.downloadDebugVideo(
      video.storageKey,
    );
    pipeline(stream, createWriteStream(localPath));
    return localPath;
  }
}
