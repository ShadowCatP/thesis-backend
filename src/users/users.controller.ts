import {
  Body,
  Controller,
  Delete,
  FileTypeValidator,
  Get,
  MaxFileSizeValidator,
  Param,
  ParseFilePipe,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { AccessTokenUser } from '../auth/types/current-user.type';
import { UpdateUserDto } from './dtos/update-user.dto';
import { UsersService } from './users.service';
import { FileInterceptor } from '@nestjs/platform-express';
import { FollowsService } from '../follows/follows.service';
import { USER_COLORS } from '../common/constants';

const MAX_AVATAR_SIZE = 5 * 1024 * 1024;

@Controller('users')
export class UsersController {
  constructor(
    private usersService: UsersService,
    private followsService: FollowsService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@CurrentUser() user: AccessTokenUser) {
    return this.usersService.getPublicProfile(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('me')
  @UseInterceptors(FileInterceptor('avatar'))
  async updateMe(
    @CurrentUser() user: AccessTokenUser,
    @Body() dto: UpdateUserDto,
    @UploadedFile(
      new ParseFilePipe({
        fileIsRequired: false,
        validators: [
          new MaxFileSizeValidator({ maxSize: MAX_AVATAR_SIZE }),
          new FileTypeValidator({ fileType: /^image\/(jpeg|png|webp)$/ }),
        ],
      }),
    )
    avatar?: Express.Multer.File,
  ) {
    return this.usersService.updateUser(user.id, dto, avatar);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('me')
  deleteMe(@CurrentUser() user: AccessTokenUser) {
    return this.usersService.deleteUser(user.id);
  }

  @Get('colors')
  listColors() {
    return USER_COLORS;
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/follow')
  followUser(@CurrentUser() user: AccessTokenUser, @Param('id') id: string) {
    return this.followsService.follow(user.id, id);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id/follow')
  unfollowUser(@CurrentUser() user: AccessTokenUser, @Param('id') id: string) {
    return this.followsService.unfollow(user.id, id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me/following')
  getFollowingUsers(@CurrentUser() user: AccessTokenUser) {
    return this.followsService.getFollowedStreams(user.id);
  }
}
