import { Test, TestingModule } from '@nestjs/testing';
import { FollowsService } from './follows.service';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { DbService } from '../db/db.service';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Follow, User } from '@prisma/client';

export function createMockUser(overrides?: Partial<User>): User {
  return {
    id: 'user-1',
    email: 'user1@example.com',
    username: 'user1',
    avatarUrl: null,
    password: 'hashed-password',
    refreshTokenHash: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

export function createMockFollow(overrides?: Partial<Follow>): Follow {
  return {
    followerId: 'user-1',
    followingId: 'user-2',
    createdAt: new Date(),
    ...overrides,
  };
}

describe('FollowsService', () => {
  let service: FollowsService;
  let dbService: DeepMockProxy<DbService>;

  beforeEach(async () => {
    jest.clearAllMocks();
    dbService = mockDeep<DbService>();

    const module: TestingModule = await Test.createTestingModule({
      providers: [FollowsService, { provide: DbService, useValue: dbService }],
    }).compile();

    service = module.get<FollowsService>(FollowsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('follow', () => {
    it('should throw ConflictException if follower tries to follow themselves', async () => {
      await expect(service.follow('user-1', 'user-1')).rejects.toThrow(
        ConflictException,
      );

      expect(dbService.user.findUnique).not.toHaveBeenCalled();
      expect(dbService.follow.upsert).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException if target user does not exist', async () => {
      dbService.user.findUnique.mockResolvedValue(null);

      await expect(service.follow('user-1', 'user-2')).rejects.toThrow(
        NotFoundException,
      );

      expect(dbService.user.findUnique).toHaveBeenCalledTimes(1);
    });

    it('should upsert follow relationship when target exists and follower is different', async () => {
      const targetUser = createMockUser({ id: 'user-2' });
      const mockFollow = createMockFollow({
        followerId: 'user-1',
        followingId: 'user-2',
      });

      dbService.user.findUnique.mockResolvedValue(targetUser);
      dbService.follow.upsert.mockResolvedValue(mockFollow);

      const result = await service.follow('user-1', 'user-2');

      expect(dbService.user.findUnique).toHaveBeenCalledTimes(1);
      expect(dbService.follow.upsert).toHaveBeenCalledTimes(1);
      expect(result).toEqual(mockFollow);
    });
  });

  describe('unfollow', () => {
    it('should delete follow relationship', async () => {
      const deleteResult = { count: 1 };
      dbService.follow.deleteMany.mockResolvedValue(deleteResult);

      const result = await service.unfollow('user-1', 'user-2');

      expect(dbService.follow.deleteMany).toHaveBeenCalledTimes(1);
      expect(result).toEqual(deleteResult);
    });
  });

  describe('isFollowing', () => {
    it('should return false if followerId is undefined', async () => {
      const result = await service.isFollowing(undefined, 'user-2');

      expect(result).toBe(false);
      expect(dbService.follow.findUnique).not.toHaveBeenCalled();
    });

    it('should return true if follow record exists', async () => {
      const mockFollow = createMockFollow({
        followerId: 'user-1',
        followingId: 'user-2',
      });
      dbService.follow.findUnique.mockResolvedValue(mockFollow);

      const result = await service.isFollowing('user-1', 'user-2');

      expect(dbService.follow.findUnique).toHaveBeenCalledTimes(1);
      expect(result).toBe(true);
    });

    it('should return false if follow record does not exist', async () => {
      dbService.follow.findUnique.mockResolvedValue(null);

      const result = await service.isFollowing('user-1', 'user-2');

      expect(dbService.follow.findUnique).toHaveBeenCalledTimes(1);
      expect(result).toBe(false);
    });
  });

  describe('followerCount', () => {
    it('should return count of followers for a given user', async () => {
      dbService.follow.count.mockResolvedValue(5);

      const result = await service.followerCount('user-1');

      expect(dbService.follow.count).toHaveBeenCalledTimes(1);
      expect(result).toBe(5);
    });
  });

  describe('getFollowedStreams', () => {
    it('should return mapped streams filtering out users without streams', async () => {
      const mockRows = [
        {
          following: {
            username: 'streamer1',
            stream: { id: 'stream-1', title: 'Live Gaming', isLive: true },
          },
        },
        {
          following: {
            username: 'streamer2',
            stream: null,
          },
        },
        {
          following: {
            username: 'streamer3',
            stream: { id: 'stream-3', title: 'IRL Chat', isLive: false },
          },
        },
      ] as const;

      dbService.follow.findMany.mockResolvedValue(mockRows as never);

      const result = await service.getFollowedStreams('user-1');

      expect(dbService.follow.findMany).toHaveBeenCalledTimes(1);

      expect(result).toEqual([
        {
          id: mockRows[0].following.stream.id,
          title: mockRows[0].following.stream.title,
          isLive: mockRows[0].following.stream.isLive,
          username: mockRows[0].following.username,
        },
        {
          id: mockRows[2].following.stream.id,
          title: mockRows[2].following.stream.title,
          isLive: mockRows[2].following.stream.isLive,
          username: mockRows[2].following.username,
        },
      ]);
    });

    it('should return an empty array if user follows nobody', async () => {
      dbService.follow.findMany.mockResolvedValue([]);

      const result = await service.getFollowedStreams('user-1');

      expect(result).toEqual([]);
    });
  });
});
