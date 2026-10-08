import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { DbService } from '../db/db.service';
import { FollowsService } from '../follows/follows.service';
import type {
  PublicStreamDetailsDto,
  PublicStreamDto,
  RecommendedStreamDto,
  StreamResponseDto,
} from './dtos/stream-response.dto';
import { UpdateStreamDto } from './dtos/update-stream.dto';
import { ValidateStreamKeyDto } from './dtos/validate-stream-key.dto';
import { ModerationService } from './moderation.service';
import { ViewerService } from './viewer.service';

@Injectable()
export class StreamsService {
  constructor(
    private db: DbService,
    private followsService: FollowsService,
    private viewerService: ViewerService,
    private moderationService: ModerationService,
  ) {}

  async validatePublishStream(dto: ValidateStreamKeyDto) {
    if (dto.action !== 'publish') {
      throw new ForbiddenException();
    }

    const stream = await this.db.stream.findUnique({
      where: { id: dto.path },
    });

    if (!stream || stream.isBanned || stream.streamKey !== dto.token) {
      throw new UnauthorizedException('Invalid stream key');
    }
  }

  async getPublic(
    categorySlug?: string,
    viewerId?: string,
  ): Promise<PublicStreamDto[]> {
    const streams = await this.db.stream.findMany({
      where: {
        isLive: true,
        isBanned: false,
        ...(categorySlug ? { category: { slug: categorySlug } } : {}),
        ...(viewerId ? {} : { isAgeRestricted: false }),
      },
      select: {
        id: true,
        title: true,
        thumbnailUrl: true,
        isAgeRestricted: true,
        category: { select: { id: true, slug: true, name: true } },
        user: {
          select: { id: true, username: true, avatarUrl: true, color: true },
        },
      },
    });
    const counts = this.viewerService.getViewerCounts(streams.map((s) => s.id));
    return streams.map((s) => ({ ...s, viewerCount: counts[s.id] ?? 0 }));
  }

  async getPublicById(
    id: string,
    viewerId?: string,
  ): Promise<PublicStreamDetailsDto> {
    const stream = await this.db.stream.findUnique({
      where: { id, isBanned: false },
      select: {
        id: true,
        title: true,
        isLive: true,
        isAgeRestricted: true,
        userId: true,
        category: { select: { id: true, slug: true, name: true } },
        user: {
          select: { id: true, username: true, avatarUrl: true, color: true },
        },
      },
    });
    if (!stream) {
      throw new NotFoundException('Stream not found');
    }
    if (stream.isAgeRestricted && !viewerId) {
      throw new ForbiddenException(
        'You need to log in in order to view age restricted streams',
      );
    }

    const { userId, ...publicFields } = stream;
    const [isFollowing, followerCount, role] = await Promise.all([
      this.followsService.isFollowing(viewerId, userId),
      this.followsService.followerCount(userId),
      this.moderationService.getRole(id, viewerId),
    ]);

    return {
      ...publicFields,
      ownerId: userId,
      isOwner: role === 'owner',
      isModerator: role == 'moderator',
      isFollowing,
      followerCount,
      viewerCount: this.viewerService.getViewerCount(id),
    };
  }

  async getOrCreateForUser(userId: string): Promise<StreamResponseDto> {
    const existing = await this.db.stream.findUnique({ where: { userId } });
    if (existing) return existing;

    return this.db.stream.create({
      data: { userId, streamKey: this.generateStreamKey() },
    });
  }

  async rotateKey(userId: string) {
    const stream = await this.db.stream.findUnique({ where: { userId } });
    if (stream?.isBanned) {
      throw new ForbiddenException('Stream is banned');
    }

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
    if (stream.isBanned && isLive) return;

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
    if (stream.isBanned) {
      throw new ForbiddenException('Stream is banned');
    }

    if (dto.categoryId) {
      const category = await this.db.streamCategory.findUnique({
        where: { id: dto.categoryId },
      });
      if (!category) throw new NotFoundException('Category not found');
    }

    return this.db.stream.update({ where: { id: streamId }, data: dto });
  }

  private generateStreamKey(): string {
    return randomBytes(24).toString('hex');
  }

  async getRecommended(
    viewerId?: string,
  ): Promise<RecommendedStreamDto | null> {
    const liveStreams = await this.db.stream.findMany({
      where: {
        isLive: true,
        isBanned: false,
        ...(viewerId ? { userId: { not: viewerId } } : {}),
        ...(viewerId ? {} : { isAgeRestricted: false }),
      },
      select: {
        id: true,
        title: true,
        userId: true,
        isLive: true,
        isAgeRestricted: true,
        category: { select: { id: true, slug: true, name: true } },
        user: {
          select: { id: true, username: true, avatarUrl: true, color: true },
        },
      },
    });

    if (liveStreams.length === 0) return null;

    const viewerCounts = this.viewerService.getViewerCounts(
      liveStreams.map((s) => s.id),
    );

    let candidates = liveStreams;

    if (viewerId) {
      const followed = await this.db.follow.findMany({
        where: { followerId: viewerId },
        select: { followingId: true },
      });
      const followedIds = new Set(followed.map((f) => f.followingId));
      const followedLive = liveStreams.filter((s) => followedIds.has(s.userId));

      if (followedLive.length > 0) {
        candidates = followedLive;
      }
    }

    const topCount = Math.max(
      ...candidates.map((s) => viewerCounts[s.id] ?? 0),
    );
    const topTied = candidates.filter(
      (s) => (viewerCounts[s.id] ?? 0) === topCount,
    );
    const picked = topTied[Math.floor(Math.random() * topTied.length)];

    return {
      id: picked.id,
      title: picked.title,
      isLive: picked.isLive,
      category: picked.category,
      viewerCount: viewerCounts[picked.id] ?? 0,
      user: picked.user,
    };
  }
}
