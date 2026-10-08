import {
  Controller,
  Get,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RecordingsService } from './recordings.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AccessTokenUser } from '../auth/types/current-user.type';
import type { Response } from 'express';

@UseGuards(JwtAuthGuard)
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

  @Get('me/download')
  async download(
    @CurrentUser() user: AccessTokenUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const body = await this.recordingsService.openDownload(user.id);
    const day = new Date().toISOString().slice(0, 10);
    res.set({
      'Content-Type': 'video/mp4',
      'Content-Disposition': `attachment; filename="stream-${day}.mp4"`,
    });
    return new StreamableFile(body);
  }
}
