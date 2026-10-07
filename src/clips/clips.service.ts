import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DbService } from '../db/db.service';
import { StorageService } from '../storage/storage.service';
import { ConfigService } from '@nestjs/config';
import {
  fetchPlaylist,
  parseSegments,
  resolveVariantUri,
} from '../common/utils/hls';
import type { HlsSegment } from '../common/utils/hls';
import { randomUUID } from 'crypto';
import { mkdtemp, rm, writeFile } from 'fs/promises';
import { join } from 'path';
import { tmpdir } from 'os';
import { spawn } from 'child_process';

const MAX_CLIP_DURATION_SEC = 60;

@Injectable()
export class ClipsService {
  constructor(
    private db: DbService,
    private storageService: StorageService,
    private configService: ConfigService,
  ) {}

  async createClip(
    streamId: string,
    creatorId: string,
    title: string,
    durationSec: number,
  ) {
    if (durationSec <= 0 || durationSec > MAX_CLIP_DURATION_SEC) {
      throw new BadRequestException(
        `Duration must be between 1 and ${MAX_CLIP_DURATION_SEC} seconds`,
      );
    }

    const stream = await this.db.stream.findUnique({ where: { id: streamId } });
    if (!stream) throw new NotFoundException('Stream not found');
    if (!stream.isLive)
      throw new BadRequestException('Can only clip a live stream');

    const playlistUrl = `${this.hlsUrl.replace(/\/$/, '')}/${streamId}/index.m3u8`;
    const masterPlaylist = await fetchPlaylist(playlistUrl);
    const variantUrl = resolveVariantUri(masterPlaylist, playlistUrl);
    const variantPlaylist = variantUrl
      ? await fetchPlaylist(variantUrl)
      : masterPlaylist;
    const allSegments = parseSegments(
      variantPlaylist,
      variantUrl ?? playlistUrl,
    );

    // Walk backward from the newest segment until we've covered the
    // requested duration.
    const selected: HlsSegment[] = [];
    let covered = 0;
    for (let i = allSegments.length - 1; i >= 0 && covered < durationSec; i--) {
      selected.unshift(allSegments[i]);
      covered += allSegments[i].durationSeconds;
    }

    if (selected.length === 0) {
      throw new BadRequestException(
        'Not enough buffered video to create a clip yet',
      );
    }

    const clipId = randomUUID();
    const workDir = await mkdtemp(join(tmpdir(), 'clip-'));

    try {
      const localFiles: string[] = [];
      for (const [index, segment] of selected.entries()) {
        const res = await fetch(segment.uri);
        if (!res.ok) throw new Error(`Failed to fetch segment: ${res.status}`);
        const buffer = Buffer.from(await res.arrayBuffer());
        const localPath = join(workDir, `seg${index}.ts`);
        await writeFile(localPath, buffer);
        localFiles.push(localPath);
      }

      const concatListPath = join(workDir, 'concat.txt');
      await writeFile(
        concatListPath,
        localFiles.map((f) => `file '${f}'`).join('\n'),
      );

      const outputPath = join(workDir, 'clip.mp4');
      await this.runFfmpegConcat(concatListPath, outputPath);

      const clipBuffer = await this.readFile(outputPath);
      const videoKey = await this.storageService.uploadClip(clipId, clipBuffer);

      return this.db.clip.create({
        data: {
          id: clipId,
          streamId,
          creatorId,
          title,
          videoUrl: this.storageService.getClipUrl(videoKey),
          duration: Math.round(covered),
        },
      });
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  }

  listForStream(streamId: string) {
    return this.db.clip.findMany({
      where: { streamId },
      orderBy: { createdAt: 'desc' },
      include: { creator: { select: { username: true } } },
    });
  }

  async deleteClip(requesterId: string, clipId: string) {
    const clip = await this.db.clip.findUnique({
      where: { id: clipId },
      include: { stream: true },
    });
    if (!clip) throw new NotFoundException('Clip not found');

    const isCreator = clip.creatorId === requesterId;
    const isStreamOwner = clip.stream.userId === requesterId;
    if (!isCreator && !isStreamOwner) {
      throw new ForbiddenException('You cannot delete this clip');
    }

    return this.db.clip.delete({ where: { id: clipId } });
  }

  private runFfmpegConcat(
    concatListPath: string,
    outputPath: string,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const ffmpeg = spawn('ffmpeg', [
        '-y',
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        concatListPath,
        '-c',
        'copy',
        outputPath,
      ]);

      let stderr = '';
      ffmpeg.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()));
      ffmpeg.on('error', reject);
      ffmpeg.on('close', (code) =>
        code === 0 ? resolve() : reject(new Error(stderr)),
      );
    });
  }

  private readFile(path: string) {
    return import('fs/promises').then((fs) => fs.readFile(path));
  }

  private get hlsUrl() {
    return this.configService.getOrThrow<string>('MEDIAMTX_HLS_URL');
  }
}
