import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DbService } from '../db/db.service';

export type ChatRole = 'owner' | 'moderator' | 'viewer';

@Injectable()
export class ModerationService {
  constructor(private db: DbService) {}

  async getRole(streamId: string, userId?: string): Promise<ChatRole> {
    if (!userId) return 'viewer';

    const stream = await this.db.stream.findUnique({ where: { id: streamId } });
    if (stream?.userId === userId) return 'owner';

    const isModerator = await this.db.streamModerator.findUnique({
      where: { streamId_userId: { streamId, userId } },
    });

    return isModerator ? 'moderator' : 'viewer';
  }

  async canModerate(streamId: string, userId?: string) {
    const role = await this.getRole(streamId, userId);
    return role === 'owner' || role === 'moderator';
  }

  async addModerator(requesterId: string, streamId: string, username: string) {
    const stream = await this.db.stream.findUnique({ where: { id: streamId } });
    if (!stream) throw new NotFoundException('Stream not found');
    if (stream.userId !== requesterId) throw new ForbiddenException();

    const targetUser = await this.db.user.findUnique({ where: { username } });
    if (!targetUser) throw new NotFoundException('User not found');
    if (targetUser.id === requesterId)
      throw new ConflictException('Cannot moderate own channel');

    return this.db.streamModerator.upsert({
      where: { streamId_userId: { streamId, userId: targetUser.id } },
      update: {},
      create: { streamId, userId: targetUser.id },
    });
  }

  async removeModerator(
    requesterId: string,
    streamId: string,
    targetUserId: string,
  ) {
    const stream = await this.db.stream.findUnique({ where: { id: streamId } });
    if (!stream) throw new NotFoundException('Stream not found');
    if (stream.userId !== requesterId) throw new ForbiddenException();

    return this.db.streamModerator.deleteMany({
      where: { streamId, userId: targetUserId },
    });
  }

  async listModerators(requesterId: string, streamId: string) {
    const stream = await this.db.stream.findUnique({ where: { id: streamId } });
    if (!stream) throw new NotFoundException('Stream not found');
    if (stream.userId !== requesterId) throw new ForbiddenException();

    return this.db.streamModerator.findMany({
      where: { streamId },
      select: {
        user: { select: { id: true, username: true, avatarUrl: true } },
      },
    });
  }
}
