import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { StreamsService } from './streams.service';
import { ValidateStreamKeyDto } from './dtos/validate-stream-key.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AccessTokenUser } from '../auth/types/current-user.type';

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

  @Get()
  getPublic() {
    return this.streamsService.getPublic();
  }

  @Get(':id')
  getPublicById(@Param('id') id: string) {
    return this.streamsService.getPublicById(id);
  }
}
