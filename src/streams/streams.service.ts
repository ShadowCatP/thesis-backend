import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { DbService } from '../db/db.service';
import { ValidateStreamKeyDto } from './dtos/validate-stream-key.dto';
import { randomBytes } from 'crypto';

@Injectable()
export class StreamsService {
  constructor(private db: DbService) {}

  async validatePublishStream(dto: ValidateStreamKeyDto) {
    if (dto.action !== 'publish') {
      throw new ForbiddenException();
    }

    if (!dto.token) {
      throw new UnauthorizedException('Missing stream key');
    }

    const stream = await this.db.stream.findUnique({
      where: { streamKey: dto.token },
    });

    if (!stream) {
      throw new UnauthorizedException('Invalid stream key');
    }
  }

  async getOrCreateForUser(userId: string) {
    const existing = await this.db.stream.findUnique({ where: { userId } });
    if (existing) return existing;

    return this.db.stream.create({
      data: { userId, streamKey: this.generateStreamKey() },
    });
  }

  async rotateKey(userId: string) {
    const streamKey = this.generateStreamKey();

    return this.db.stream.upsert({
      where: { userId },
      update: { streamKey },
      create: { userId, streamKey },
    });
  }

  private generateStreamKey(): string {
    return randomBytes(24).toString('hex');
  }
}
