import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { StreamsService } from './streams.service';
import { ValidateStreamKeyDto } from './dtos/validate-stream-key.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AccessTokenUser } from '../auth/types/current-user.type';
import { HookStreamUpdateDto, UpdateStreamDto } from './dtos/update-stream.dto';
import { StreamHookGuard } from './guards/stream-hook.guard';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';

@Controller('streams')
export class StreamsController {
  constructor(private streamsService: StreamsService) {}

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
  @Get()
  getPublic() {
    return this.streamsService.getPublic();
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
}
