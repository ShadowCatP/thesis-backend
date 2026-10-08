import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AccessTokenUser } from '../auth/types/current-user.type';
import { RecordingsService } from './recordings.service';

@Controller('recordings')
export class RecordingsController {
  constructor(private recordingsService: RecordingsService) {}

  @Get('me')
  async status(@CurrentUser() user: AccessTokenUser) {
    const rec = await this.recordingsService.getForUser(user.id);
    if (!rec) return { available: false };
    return {
      available: true,
      startedAt: rec.startedAt,
      endedAt: rec.endedAt,
      expiresAt: rec.expiresAt,
    };
  }

  @Get(':streamId/video')
  async video(
    @Param('streamId') streamId: string,
    @Query('download') download: string | undefined,
    @Res() res: Response,
  ) {
    const rec = await this.recordingsService.getForStream(streamId);
    if (!rec) throw new NotFoundException();

    if (download !== undefined) {
      res.attachment(`stream-${rec.endedAt.toISOString().slice(0, 10)}.mp4`);
    }

    res.sendFile(this.recordingsService.videoPath(streamId), (err) => {
      if (err && !res.headersSent) res.status(404).end();
    });
  }
}
