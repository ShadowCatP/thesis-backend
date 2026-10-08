import { Test, TestingModule } from '@nestjs/testing';
import { StreamsService } from './streams.service';
import { DbService } from '../db/db.service';
import { ValidateStreamKeyDto } from './dtos/validate-stream-key.dto';
import {
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { createMockStream } from '../common/utils/test-mocks';
import { FollowsService } from '../follows/follows.service';
import { ViewerService } from './viewer.service';
import type { Stream } from '@prisma/client';
import { ModerationService } from './moderation.service';

type RecommendedStream = Stream & {
  user: { id: string; username: string; avatarUrl: string | null };
  category: { id: string; slug: string; name: string } | null;
};

describe('StreamsService', () => {
  let service: StreamsService;
  let dbService: DeepMockProxy<DbService>;
  let followsService: DeepMockProxy<FollowsService>;
  let viewerService: DeepMockProxy<ViewerService>;
  let moderationService: DeepMockProxy<ModerationService>;

  const createRecommendedStream = (
    overrides: Partial<RecommendedStream> = {},
  ): RecommendedStream => ({
    ...createMockStream(),
    user: { id: 'user-1', username: 'streamer1', avatarUrl: null },
    category: {
      id: 'category-1',
      slug: 'category-1',
      name: 'Category 1',
    },
    ...overrides,
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    dbService = mockDeep<DbService>();
    followsService = mockDeep<FollowsService>();
    viewerService = mockDeep<ViewerService>();
    moderationService = mockDeep<ModerationService>();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StreamsService,
        {
          provide: DbService,
          useValue: dbService,
        },
        {
          provide: FollowsService,
          useValue: followsService,
        },
        {
          provide: ViewerService,
          useValue: viewerService,
        },
        {
          provide: ModerationService,
          useValue: moderationService,
        },
      ],
    }).compile();

    service = module.get<StreamsService>(StreamsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('validatePublishStream', () => {
    it('should throw ForbiddenException when action is not "publish"', async () => {
      const dto: ValidateStreamKeyDto = {
        action: 'subscribe',
        path: 'stream-1',
        token: 'valid',
      };

      await expect(service.validatePublishStream(dto)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should throw UnauthorizedException when stream is not found', async () => {
      const dto: ValidateStreamKeyDto = {
        action: 'publish',
        path: 'stream-1',
        token: 'valid',
      };

      await expect(service.validatePublishStream(dto)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw UnauthorizedException when token does not match stream key', async () => {
      dbService.stream.findUnique.mockResolvedValue(
        createMockStream({ streamKey: 'valid', isLive: true }),
      );
      const dto: ValidateStreamKeyDto = {
        action: 'publish',
        path: 'stream-1',
        token: 'invalid',
      };

      await expect(service.validatePublishStream(dto)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should successfully validate when action is publish and token matches streamKey', async () => {
      dbService.stream.findUnique.mockResolvedValue(
        createMockStream({ streamKey: 'valid', isLive: true }),
      );
      const dto: ValidateStreamKeyDto = {
        action: 'publish',
        path: 'stream-1',
        token: 'valid',
      };

      await expect(service.validatePublishStream(dto)).resolves.not.toThrow();
    });

    it('should reject banned streams even with a valid stream key', async () => {
      dbService.stream.findUnique.mockResolvedValue(
        createMockStream({ streamKey: 'valid', isBanned: true }),
      );

      await expect(
        service.validatePublishStream({
          action: 'publish',
          path: 'stream-1',
          token: 'valid',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('getPublic', () => {
    it('should return a list of public streams', async () => {
      const mockStreams = createMockStream([
        {
          id: '1',
          streamKey: 'stream-key-1',
          title: 'Stream 1',
          isLive: true,
          userId: 'user-1',
          user: { id: 'user-1', username: 'user1', avatarUrl: null },
          category: {
            id: 'category-1',
            slug: 'category-1',
            name: 'Category 1',
          },
        },
        {
          id: '2',
          streamKey: 'stream-key-2',
          title: 'Stream 2',
          isLive: false,
          userId: 'user-2',
          user: { id: 'user-2', username: 'user2', avatarUrl: null },
          category: null,
        },
      ]);

      dbService.stream.findMany.mockResolvedValue(mockStreams);
      viewerService.getViewerCounts.mockReturnValue({ '1': 4, '2': 0 });

      const result = await service.getPublic();

      expect(result).toEqual([
        { ...mockStreams[0], viewerCount: 4 },
        { ...mockStreams[1], viewerCount: 0 },
      ]);
    });

    it('should exclude age-restricted streams for unauthorized viewers', async () => {
      const streams = createMockStream([
        {
          id: 'public-stream',
          isLive: true,
          isAgeRestricted: false,
        },
      ]);
      dbService.stream.findMany.mockResolvedValue(streams);
      viewerService.getViewerCounts.mockReturnValue({ 'public-stream': 3 });

      const result = await service.getPublic();

      expect(result).toEqual([{ ...streams[0], viewerCount: 3 }]);
      expect(dbService.stream.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { isLive: true, isAgeRestricted: false, isBanned: false },
        }),
      );
    });

    it('should return age-restricted streams for authorized viewers', async () => {
      const ageRestrictedStreams = createMockStream([
        {
          id: 'restricted-stream',
          title: 'Age Restricted Stream',
          isLive: true,
          isAgeRestricted: true,
        },
      ]);
      dbService.stream.findMany.mockResolvedValue(ageRestrictedStreams);
      viewerService.getViewerCounts.mockReturnValue({
        'restricted-stream': 2,
      });

      const result = await service.getPublic(undefined, 'viewer-1');

      expect(result).toEqual([{ ...ageRestrictedStreams[0], viewerCount: 2 }]);
      expect(dbService.stream.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { isLive: true, isBanned: false },
        }),
      );
    });

    it('should filter streams by category slug', async () => {
      dbService.stream.findMany.mockResolvedValue([]);
      viewerService.getViewerCounts.mockReturnValue({});

      await service.getPublic('music');

      expect(dbService.stream.findMany).toHaveBeenCalledTimes(1);
    });
  });

  describe('getPublicById', () => {
    it('should throw NotFoundException when stream does not exist', async () => {
      dbService.stream.findUnique.mockResolvedValue(null);

      await expect(service.getPublicById('123')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw ForbiddenException for unauthorized age-restricted streams', async () => {
      const ageRestrictedStream = createMockStream({
        id: 'restricted-stream',
        isAgeRestricted: true,
      });
      dbService.stream.findUnique.mockResolvedValue({
        ...ageRestrictedStream,
        category: null,
        user: {
          id: ageRestrictedStream.userId,
          username: 'streamer1',
          avatarUrl: null,
          color: '#ffffff',
        },
      } as never);

      await expect(
        service.getPublicById(ageRestrictedStream.id),
      ).rejects.toThrow(ForbiddenException);
      expect(followsService.isFollowing).not.toHaveBeenCalled();
      expect(moderationService.getRole).not.toHaveBeenCalled();
    });

    it('should return public fields with isOwner true when viewerId matches userId', async () => {
      const mockStream = createMockStream({
        id: 'stream-1',
        title: 'Title',
        isLive: true,
        userId: 'user-123',
        user: { id: 'user-123', username: 'host', avatarUrl: null },
      });
      dbService.stream.findUnique.mockResolvedValue({
        id: mockStream.id,
        title: mockStream.title,
        isLive: mockStream.isLive,
        userId: mockStream.userId,
        category: {
          id: 'category-1',
          slug: 'category-1',
          name: 'Category 1',
        },
        user: mockStream.user,
      } as never);
      followsService.isFollowing.mockResolvedValue(false);
      followsService.followerCount.mockResolvedValue(5);
      moderationService.getRole.mockResolvedValue('owner');
      viewerService.getViewerCount.mockReturnValue(7);

      const result = await service.getPublicById(
        mockStream.id,
        mockStream.userId,
      );

      expect(result).toEqual({
        id: mockStream.id,
        title: mockStream.title,
        isLive: mockStream.isLive,
        user: mockStream.user,
        category: {
          id: 'category-1',
          slug: 'category-1',
          name: 'Category 1',
        },
        ownerId: mockStream.userId,
        isOwner: true,
        isModerator: false,
        isFollowing: false,
        followerCount: 5,
        viewerCount: 7,
      });
    });

    it('should return public fields with isOwner false when viewerId does not match userId', async () => {
      const mockStream = createMockStream({
        id: 'stream-1',
        title: 'Title',
        isLive: true,
        userId: 'user-123',
        user: { id: 'user-123', username: 'host', avatarUrl: null },
      });
      dbService.stream.findUnique.mockResolvedValue({
        id: mockStream.id,
        title: mockStream.title,
        isLive: mockStream.isLive,
        userId: mockStream.userId,
        category: null,
        user: mockStream.user,
      } as never);
      followsService.isFollowing.mockResolvedValue(true);
      followsService.followerCount.mockResolvedValue(5);
      moderationService.getRole.mockResolvedValue('viewer');
      viewerService.getViewerCount.mockReturnValue(3);

      const result = await service.getPublicById(mockStream.id, 'user-321');

      expect(result).toEqual({
        id: mockStream.id,
        title: mockStream.title,
        isLive: mockStream.isLive,
        user: mockStream.user,
        category: null,
        ownerId: mockStream.userId,
        isOwner: false,
        isModerator: false,
        isFollowing: true,
        followerCount: 5,
        viewerCount: 3,
      });
    });
  });

  describe('getOrCreateForUser', () => {
    it('should return existing stream if it already exists', async () => {
      const mockStream = createMockStream();
      dbService.stream.findUnique.mockResolvedValue(mockStream);

      const result = await service.getOrCreateForUser(mockStream.userId);

      expect(result).toEqual(mockStream);
      expect(dbService.stream.create).not.toHaveBeenCalled();
    });

    it('should create and return a new stream if it does not existing for the user', async () => {
      const userId = 'user-123';
      const mockStream = createMockStream({ userId });

      dbService.stream.findUnique.mockResolvedValue(null);
      dbService.stream.create.mockResolvedValue(mockStream);

      const result = await service.getOrCreateForUser(userId);

      expect(result).toEqual(mockStream);
      expect(dbService.stream.create).toHaveBeenCalledWith({
        data: {
          userId,
          // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
          streamKey: expect.stringMatching(/^[a-f0-9]{48}$/),
        },
      });
    });
  });

  describe('rotateKey', () => {
    it('should reject rotation for a banned stream', async () => {
      dbService.stream.findUnique.mockResolvedValue(
        createMockStream({ userId: 'user-123', isBanned: true }),
      );

      await expect(service.rotateKey('user-123')).rejects.toThrow(
        ForbiddenException,
      );
      expect(dbService.stream.upsert).not.toHaveBeenCalled();
    });

    it('should upsert the stream with a new 48-character hex streamKey', async () => {
      const mockStream = createMockStream({
        userId: 'user-123',
        streamKey: 'new-key',
      });
      dbService.stream.upsert.mockResolvedValue(mockStream);

      const result = await service.rotateKey('user-123');

      expect(dbService.stream.upsert).toHaveBeenCalledWith({
        where: { userId: 'user-123' },
        update: {
          // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
          streamKey: expect.stringMatching(/^[a-f0-9]{48}$/),
        },
        create: {
          userId: 'user-123',
          // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
          streamKey: expect.stringMatching(/^[a-f0-9]{48}$/),
        },
      });
      expect(result).toEqual(mockStream);
    });
  });

  describe('setLive', () => {
    it('should do nothing if stream is not found', async () => {
      dbService.stream.findUnique.mockResolvedValue(null);

      await service.setLive('stream-1', true);

      expect(dbService.stream.update).not.toHaveBeenCalled();
    });

    it('should update isLive status if stream exists', async () => {
      dbService.stream.findUnique.mockResolvedValue(createMockStream());

      await service.setLive('stream-1', true);

      expect(dbService.stream.update).toHaveBeenCalledWith({
        where: { id: 'stream-1' },
        data: { isLive: true },
      });
    });
  });

  describe('updateStream', () => {
    it('should reject updates for a banned stream', async () => {
      dbService.stream.findUnique.mockResolvedValue(
        createMockStream({ userId: 'user-123', isBanned: true }),
      );

      await expect(
        service.updateStream('user-123', 'stream-1', { title: 'New Title' }),
      ).rejects.toThrow(ForbiddenException);
      expect(dbService.stream.update).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException if stream does not exist', async () => {
      dbService.stream.findUnique.mockResolvedValue(null);

      await expect(
        service.updateStream('user-123', 'stream-1', { title: 'New Title' }),
      ).rejects.toThrow(NotFoundException);
      expect(dbService.stream.update).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException if user is not the stream owner', async () => {
      dbService.stream.findUnique.mockResolvedValue(
        createMockStream({ userId: 'owner-user' }),
      );

      await expect(
        service.updateStream('wrong-user', 'stream-1', { title: 'New Title' }),
      ).rejects.toThrow(NotFoundException);
      expect(dbService.stream.update).not.toHaveBeenCalled();
    });

    it('should update and return stream if user is owner', async () => {
      const dto = { title: 'New Stream Title' };
      const updatedStream = createMockStream(dto);

      dbService.stream.findUnique.mockResolvedValue(createMockStream());
      dbService.stream.update.mockResolvedValue(updatedStream);

      const result = await service.updateStream('user-123', 'stream-1', dto);

      expect(dbService.stream.update).toHaveBeenCalledWith({
        where: { id: 'stream-1' },
        data: dto,
      });
      expect(result).toEqual(updatedStream);
    });
  });

  describe('getRecommended', () => {
    it('should return null when no streams are live', async () => {
      dbService.stream.findMany.mockResolvedValue([]);

      const result = await service.getRecommended();

      expect(result).toBeNull();
      expect(viewerService.getViewerCounts).not.toHaveBeenCalled();
      expect(dbService.follow.findMany).not.toHaveBeenCalled();
    });

    it('should return live stream with the highest viewer count for anonymous viewers', async () => {
      const streams = [
        createRecommendedStream(),
        createRecommendedStream({
          id: 'stream-2',
          title: 'Popular Stream',
          category: null,
          userId: 'user-2',
          user: { id: 'user-2', username: 'streamer2', avatarUrl: null },
        }),
      ];
      dbService.stream.findMany.mockResolvedValue(streams);
      viewerService.getViewerCounts.mockReturnValue({
        'stream-1': 3,
        'stream-2': 8,
      });

      const result = await service.getRecommended();

      expect(result).toEqual({
        id: 'stream-2',
        title: 'Popular Stream',
        category: null,
        isLive: false,
        viewerCount: 8,
        user: {
          id: 'user-2',
          username: 'streamer2',
          avatarUrl: null,
        },
      });
      expect(viewerService.getViewerCounts).toHaveBeenCalledWith([
        'stream-1',
        'stream-2',
      ]);
    });

    it('should prefer followed live streams over more popular unfollowed streams', async () => {
      const streams = [
        createRecommendedStream({
          id: 'followed-stream',
          userId: 'followed-user',
          category: null,
          user: {
            id: 'followed-user',
            username: 'followed',
            avatarUrl: null,
          },
        }),
        createRecommendedStream({
          id: 'unfollowed-stream',
          userId: 'unfollowed-user',
          category: null,
          user: {
            id: 'unfollowed-user',
            username: 'unfollowed',
            avatarUrl: null,
          },
        }),
      ];
      dbService.stream.findMany.mockResolvedValue(streams);
      dbService.follow.findMany.mockResolvedValue([
        { followingId: 'followed-user' },
      ] as never);
      viewerService.getViewerCounts.mockReturnValue({
        'followed-stream': 1,
        'unfollowed-stream': 20,
      });

      const result = await service.getRecommended('viewer-1');

      expect(result).toEqual({
        id: 'followed-stream',
        title: 'Test Stream',
        isLive: false,
        category: null,
        viewerCount: 1,
        user: {
          id: 'followed-user',
          username: 'followed',
          avatarUrl: null,
        },
      });
      expect(dbService.follow.findMany).toHaveBeenCalledWith({
        where: { followerId: 'viewer-1' },
        select: { followingId: true },
      });
    });

    it('should fall back to all live streams when viewer follows none of them', async () => {
      const streams = [
        createRecommendedStream({
          id: 'stream-1',
          userId: 'user-1',
        }),
        createRecommendedStream({
          id: 'stream-2',
          userId: 'user-2',
          category: null,
          user: { id: 'user-2', username: 'streamer2', avatarUrl: null },
        }),
      ];
      dbService.stream.findMany.mockResolvedValue(streams);
      dbService.follow.findMany.mockResolvedValue([]);
      viewerService.getViewerCounts.mockReturnValue({
        'stream-1': 2,
        'stream-2': 6,
      });

      const result = await service.getRecommended('viewer-1');

      expect(result?.id).toBe('stream-2');
      expect(result?.viewerCount).toBe(6);
    });

    it('should exclude viewer own stream before selecting recommendation', async () => {
      const stream = createRecommendedStream({ userId: 'other-user' });
      dbService.stream.findMany.mockResolvedValue([stream]);
      dbService.follow.findMany.mockResolvedValue([]);
      viewerService.getViewerCounts.mockReturnValue({ 'stream-1': 4 });

      await service.getRecommended('viewer-1');

      expect(dbService.stream.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            isLive: true,
            isBanned: false,
            userId: { not: 'viewer-1' },
          },
        }),
      );
    });

    it('should randomly select among streams tied for highest viewer count', async () => {
      const streams = [
        createRecommendedStream(),
        createRecommendedStream({
          id: 'stream-2',
          userId: 'user-2',
          category: null,
          user: { id: 'user-2', username: 'streamer2', avatarUrl: null },
        }),
      ];
      dbService.stream.findMany.mockResolvedValue(streams);
      viewerService.getViewerCounts.mockReturnValue({
        'stream-1': 5,
        'stream-2': 5,
      });
      const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0.99);

      const result = await service.getRecommended();

      expect(result?.id).toBe('stream-2');
      expect(randomSpy).toHaveBeenCalled();
      randomSpy.mockRestore();
    });
  });
});
