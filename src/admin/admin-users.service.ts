import { Injectable } from '@nestjs/common';
import { DbService } from '../db/db.service';
import { randomBytes } from 'crypto';
import bcrypt from 'bcrypt';
import { StreamsService } from '../streams/streams.service';
import { pickRandomUserColor } from '../common/constants';

export interface TestUser {
  id: string;
  email: string;
  username: string;
  password: string;
  streamId: string;
}

@Injectable()
export class AdminUsersService {
  constructor(
    private db: DbService,
    private streamsService: StreamsService,
  ) {}

  async createTestUsers(count: number) {
    const results: TestUser[] = [];

    for (let i = 0; i < count; i++) {
      const suffix = randomBytes(4).toString('hex');
      const email = `test_${suffix}@test.com`;
      const username = `test_${suffix}`;
      const password = randomBytes(6).toString('hex');

      const hashed = await bcrypt.hash(password, 10);
      const user = await this.db.user.create({
        data: {
          email,
          username,
          password: hashed,
          isTestUser: true,
          color: pickRandomUserColor(),
        },
      });

      const stream = await this.streamsService.getOrCreateForUser(user.id);

      results.push({
        id: user.id,
        email,
        username,
        password,
        streamId: stream.id,
      });
    }

    return results;
  }

  listTestUsers() {
    return this.db.user.findMany({
      where: { isTestUser: true },
      select: { id: true, email: true, username: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  deleteTestUsers(ids: string[]) {
    return this.db.user.deleteMany({
      where: { id: { in: ids }, isTestUser: true },
    });
  }
}
