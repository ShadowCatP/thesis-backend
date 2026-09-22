import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DbService } from '../db/db.service';

@Injectable()
export class FollowsService {
  constructor(private db: DbService) {}

  async follow(followerId: string, followingId: string) {
    if (followerId === followingId) {
      throw new ConflictException('Cannot follow yourself');
    }

    const target = await this.db.user.findUnique({
      where: { id: followingId },
    });
    if (!target) {
      throw new NotFoundException('User not found');
    }

    return this.db.follow.upsert({
      where: { followerId_followingId: { followerId, followingId } },
      update: {},
      create: { followerId, followingId },
    });
  }

  async unfollow(followerId: string, followingId: string) {
    return this.db.follow.deleteMany({ where: { followerId, followingId } });
  }

  async isFollowing(followerId: string | undefined, followingId: string) {
    if (!followerId) return false;
    const follow = await this.db.follow.findUnique({
      where: { followerId_followingId: { followerId, followingId } },
    });
    return Boolean(follow);
  }

  followerCount(userId: string) {
    return this.db.follow.count({ where: { followingId: userId } });
  }

  async getFollowedStreams(followerId: string) {
    const rows = await this.db.follow.findMany({
      where: { followerId },
      select: {
        following: {
          select: {
            id: true,
            username: true,
            avatarUrl: true,
            stream: { select: { id: true, isLive: true } },
          },
        },
      },
    });

    return rows
      .filter((r) => r.following.stream !== null)
      .map((r) => ({
        ...r.following.stream,
        user: {
          id: r.following.id,
          username: r.following.username,
          avatarUrl: r.following.avatarUrl,
        },
      }));
  }
}
