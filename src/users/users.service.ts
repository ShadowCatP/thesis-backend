import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DbService } from '../db/db.service';
import { Prisma } from '@prisma/client';
import { UpdateUserDto } from './dtos/update-user.dto';
import { StorageService } from '../storage/storage.service';

@Injectable()
export class UsersService {
  constructor(
    private db: DbService,
    private storageService: StorageService,
  ) {}

  findByEmail(email: string) {
    return this.db.user.findUnique({
      where: { email },
    });
  }

  findByUsername(username: string) {
    return this.db.user.findUnique({
      where: { username },
    });
  }

  async getPublicProfile(id: string) {
    const user = await this.db.user.findUnique({
      where: { id },
      select: { id: true, email: true, username: true, avatarUrl: true },
    });

    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  findById(id: string) {
    return this.db.user.findUnique({
      where: { id },
    });
  }

  create(data: Prisma.UserCreateInput) {
    return this.db.user.create({ data });
  }

  updateRefreshTokenHash(userId: string, refreshTokenHash: string | null) {
    return this.db.user.update({
      where: { id: userId },
      data: { refreshTokenHash },
    });
  }

  async updateUser(
    userId: string,
    dto: UpdateUserDto,
    avatar?: Express.Multer.File,
  ) {
    if (dto.username) {
      const existing = await this.db.user.findUnique({
        where: { username: dto.username },
      });
      if (existing && existing.id !== userId) {
        throw new ConflictException('Username is already taken');
      }
    }

    const data: Prisma.UserUpdateInput = { ...dto };

    if (avatar) {
      const key = await this.storageService.uploadAvatar(userId, avatar);
      data.avatarUrl = this.storageService.getPublicUrl(key);
    }

    return this.db.user.update({
      where: { id: userId },
      data,
      select: { id: true, email: true, username: true, avatarUrl: true },
    });
  }
}
