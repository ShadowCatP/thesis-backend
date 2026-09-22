import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { DbService } from '../db/db.service';
import { ValidateStreamKeyDto } from './dtos/validate-stream-key.dto';
import { randomBytes } from 'crypto';
import { UpdateStreamDto } from './dtos/update-stream.dto';
import { FollowsService } from '../follows/follows.service';

@Injectable()
export class StreamsService {
  constructor(
    private db: DbService,
    private followsService: FollowsService,
  ) {}

  async validatePublishStream(dto: ValidateStreamKeyDto) {
    if (dto.action !== 'publish') {
      throw new ForbiddenException();
    }

    const stream = await this.db.stream.findUnique({
      where: { id: dto.path },
    });

    if (!stream || stream.streamKey !== dto.token) {
      throw new UnauthorizedException('Invalid stream key');
    }
  }

  async getPublic() {
    return this.db.stream.findMany({
      select: {
        id: true,
        title: true,
        isLive: true,
        user: { select: { username: true } },
      },
    });
  }

  async getPublicById(id: string, viewerId?: string) {
    const stream = await this.db.stream.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        isLive: true,
        userId: true,
        user: { select: { username: true } },
      },
    });
    if (!stream) {
      throw new NotFoundException('Stream not found');
    }

    const { userId, ...publicFields } = stream;
    const [isFollowing, followerCount] = await Promise.all([
      this.followsService.isFollowing(viewerId, userId),
      this.followsService.followerCount(userId),
    ]);

    return {
      ...publicFields,
      ownerId: userId,
      isOwner: userId === viewerId,
      isFollowing,
      followerCount,
    };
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

  async setLive(path: string, isLive: boolean) {
    const stream = await this.db.stream.findUnique({ where: { id: path } });
    if (!stream) return;

    await this.db.stream.update({
      where: { id: path },
      data: { isLive },
    });
  }

  async updateStream(userId: string, streamId: string, dto: UpdateStreamDto) {
    const stream = await this.db.stream.findUnique({ where: { id: streamId } });

    if (!stream || stream.userId !== userId) {
      throw new NotFoundException('Stream not found');
    }

    return this.db.stream.update({ where: { id: streamId }, data: dto });
  }

  private generateStreamKey(): string {
    return randomBytes(24).toString('hex');
  }
}
