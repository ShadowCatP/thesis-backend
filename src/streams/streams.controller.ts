import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import type { AccessTokenUser } from '../auth/types/current-user.type';
import { HeartbeatDto } from './dtos/heartbeat.dto';
import { HookStreamUpdateDto, UpdateStreamDto } from './dtos/update-stream.dto';
import { ValidateStreamKeyDto } from './dtos/validate-stream-key.dto';
import { StreamHookGuard } from './guards/stream-hook.guard';
import { StreamsService } from './streams.service';
import { ViewerService } from './viewer.service';
import { ModerationService } from './moderation.service';
import { AddModeratorDto } from './dtos/add-moderator.dto';

@Controller('streams')
export class StreamsController {
  constructor(
    private streamsService: StreamsService,
    private viewerService: ViewerService,
    private moderationService: ModerationService,
  ) {}

  @UseGuards(OptionalJwtAuthGuard)
  @Get()
  getPublic(
    @CurrentUser() user: AccessTokenUser | null,
    @Query('category') categorySlug?: string,
  ) {
    return this.streamsService.getPublic(categorySlug, user?.id);
  }

  @Post('validate-key')
  @HttpCode(HttpStatus.NO_CONTENT)
  validateKey(@Body() dto: ValidateStreamKeyDto) {
    return this.streamsService.validatePublishStream(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  getMyStream(@CurrentUser() user: AccessTokenUser) {
    return this.streamsService.getOrCreateForUser(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('key/rotate')
  rotateKey(@CurrentUser() user: AccessTokenUser) {
    return this.streamsService.rotateKey(user.id);
  }

  @UseGuards(StreamHookGuard)
  @Post('hooks/online')
  @HttpCode(HttpStatus.NO_CONTENT)
  setOnline(@Body() dto: HookStreamUpdateDto) {
    return this.streamsService.setLive(dto.path, true);
  }

  @UseGuards(StreamHookGuard)
  @Post('hooks/offline')
  @HttpCode(HttpStatus.NO_CONTENT)
  setOffline(@Body() dto: HookStreamUpdateDto) {
    return this.streamsService.setLive(dto.path, false);
  }

  @UseGuards(OptionalJwtAuthGuard)
  @Get('recommended')
  async getRecommended(
    @CurrentUser() user: AccessTokenUser | null,
    @Res() response: Response,
  ) {
    const stream = await this.streamsService.getRecommended(
      user?.id ?? undefined,
    );
    return response.json(stream ?? null);
  }

  @UseGuards(OptionalJwtAuthGuard)
  @Get(':id')
  getPublicById(
    @Param('id') id: string,
    @CurrentUser() user: AccessTokenUser | null,
  ) {
    return this.streamsService.getPublicById(id, user?.id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  updateStream(
    @Param('id') id: string,
    @Body() dto: UpdateStreamDto,
    @CurrentUser() user: AccessTokenUser,
  ) {
    return this.streamsService.updateStream(user.id, id, dto);
  }

  @Post(':id/heartbeat')
  @HttpCode(HttpStatus.NO_CONTENT)
  heartbeat(@Param('id') id: string, @Body() dto: HeartbeatDto) {
    this.viewerService.heartbeat(id, dto.sessionId);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/moderators')
  addModerator(
    @Param('id') streamId: string,
    @Body() dto: AddModeratorDto,
    @CurrentUser() user: AccessTokenUser,
  ) {
    return this.moderationService.addModerator(user.id, streamId, dto.username);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id/moderators/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeModerator(
    @Param('id') streamId: string,
    @Param('userId') targetUserId: string,
    @CurrentUser() user: AccessTokenUser,
  ) {
    return this.moderationService.removeModerator(
      user.id,
      streamId,
      targetUserId,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id/moderators')
  listModerators(
    @Param('id') streamId: string,
    @CurrentUser() user: AccessTokenUser,
  ) {
    return this.moderationService.listModerators(user.id, streamId);
  }
}
