import { Injectable } from '@nestjs/common';
import { DbService } from '../db/db.service';
import { Prisma } from '@prisma/client';

@Injectable()
export class UsersService {
  constructor(private db: DbService) {}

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
}
