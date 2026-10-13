import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { RecordingsService } from './recordings.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AccessTokenUser } from '../auth/types/current-user.type';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';

@Controller('recordings')
export class RecordingsController {
  constructor(private recordingsService: RecordingsService) {}

  @Get(':streamId')
  async status(@Param('streamId') streamId: string) {
    const rec = await this.recordingsService.getForStream(streamId);
    if (!rec) return { available: false };
    return {
      available: true,
      startedAt: rec.startedAt,
      endedAt: rec.endedAt,
      durationSec: rec.durationSec,
    };
  }

  @UseGuards(OptionalJwtAuthGuard)
  @Get(':streamId/video')
  async video(
    @Param('streamId') streamId: string,
    @Query('download') download: string | undefined,
    @CurrentUser() user: AccessTokenUser | null,
    @Res() res: Response,
  ) {
    const ownerId = download !== undefined ? user?.id : undefined;
    const rec = await this.recordingsService.getForStream(streamId, ownerId);
    if (!rec) throw new NotFoundException();

    if (download !== undefined) {
      res.attachment(`stream-${rec.endedAt.toISOString().slice(0, 10)}.mp4`);
    }

    const body = await this.recordingsService.openStreamDownload(
      streamId,
      ownerId,
    );
    res.type('video/mp4');
    body.pipe(res);
  }
}
