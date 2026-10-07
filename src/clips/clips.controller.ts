import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AccessTokenUser } from '../auth/types/current-user.type';
import { CreateClipDto } from './dtos/create-clip.dto';
import { ClipsService } from './clips.service';

@Controller('streams')
export class ClipsController {
  constructor(private clipsService: ClipsService) {}

  @UseGuards(JwtAuthGuard)
  @Get(':id/clips/available-window')
  getAvailableWindow(@Param('id') streamId: string) {
    return this.clipsService.getAvailableWindow(streamId);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/clips')
  createClip(
    @Param('id') streamId: string,
    @Body() dto: CreateClipDto,
    @CurrentUser() user: AccessTokenUser,
  ) {
    return this.clipsService.createClip(
      streamId,
      user.id,
      dto.title,
      dto.startOffsetSec,
      dto.endOffsetSec,
    );
  }

  @Get(':id/clips')
  listClips(@Param('id') streamId: string) {
    return this.clipsService.listForStream(streamId);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('clips/:clipId')
  deleteClip(
    @Param('clipId') clipId: string,
    @CurrentUser() user: AccessTokenUser,
  ) {
    return this.clipsService.deleteClip(user.id, clipId);
  }
}
