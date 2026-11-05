import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { DbService } from '../db/db.service';
import { StorageService } from '../storage/storage.service';
import { UpdateUserDto } from './dtos/update-user.dto';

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
      select: {
        id: true,
        username: true,
        avatarUrl: true,
        color: true,
        isAdmin: true,
      },
    });

    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  getChatIdentity(userId: string) {
    return this.db.user.findUnique({
      where: { id: userId },
      select: { username: true, color: true },
    });
  }

  findById(id: string) {
    return this.db.user.findUnique({
      where: { id },
    });
  }

  create(data: Prisma.UserCreateInput) {
    return this.db.user.create({ data });
  }

  deleteUser(userId: string) {
    return this.db.user.delete({ where: { id: userId } });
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
      data.avatarUrl = this.storageService.getAvatarUrl(key);
    }

    return this.db.user.update({
      where: { id: userId },
      data,
      select: {
        id: true,
        email: true,
        username: true,
        avatarUrl: true,
        color: true,
      },
    });
  }
}
