import { Test, TestingModule } from '@nestjs/testing';
import { ModerationService } from './moderation.service';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { DbService } from '../db/db.service';
import { createMockStream, createMockUser } from '../common/utils/test-mocks';
import type { StreamModerator } from '@prisma/client';

describe('ModerationService', () => {
  let service: ModerationService;
  let dbService: DeepMockProxy<DbService>;

  beforeEach(async () => {
    jest.clearAllMocks();
    dbService = mockDeep();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ModerationService,
        { provide: DbService, useValue: dbService },
      ],
    }).compile();

    service = module.get<ModerationService>(ModerationService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getRole', () => {
    it('returns viewer when user is not authenticated', async () => {
      await expect(service.getRole('stream-1')).resolves.toBe('viewer');
      expect(dbService.stream.findUnique).not.toHaveBeenCalled();
    });

    it('returns owner for stream owner', async () => {
      dbService.stream.findUnique.mockResolvedValue(
        createMockStream({ id: 'stream-1', userId: 'user-1' }),
      );

      await expect(service.getRole('stream-1', 'user-1')).resolves.toBe(
        'owner',
      );
      expect(dbService.streamModerator.findUnique).not.toHaveBeenCalled();
    });

    it('returns moderator when user has moderator record', async () => {
      dbService.stream.findUnique.mockResolvedValue(
        createMockStream({ id: 'stream-1', userId: 'owner-1' }),
      );
      dbService.streamModerator.findUnique.mockResolvedValue({
        streamId: 'stream-1',
        userId: 'user-1',
        createdAt: new Date(),
      });

      await expect(service.getRole('stream-1', 'user-1')).resolves.toBe(
        'moderator',
      );
      expect(dbService.streamModerator.findUnique).toHaveBeenCalledWith({
        where: { streamId_userId: { streamId: 'stream-1', userId: 'user-1' } },
      });
    });

    it('returns viewer when user has no moderator record', async () => {
      dbService.stream.findUnique.mockResolvedValue(
        createMockStream({ id: 'stream-1', userId: 'owner-1' }),
      );
      dbService.streamModerator.findUnique.mockResolvedValue(null);

      await expect(service.getRole('stream-1', 'user-1')).resolves.toBe(
        'viewer',
      );
    });
  });

  describe('canModerate', () => {
    it.each([
      ['owner', 'owner-1', true],
      ['moderator', 'moderator-1', true],
      ['viewer', 'viewer-1', false],
    ])('returns %s permission correctly', async (role, userId, expected) => {
      const getRoleSpy = jest
        .spyOn(service, 'getRole')
        .mockResolvedValue(role as 'owner' | 'moderator' | 'viewer');

      await expect(service.canModerate('stream-1', userId)).resolves.toBe(
        expected,
      );
      expect(getRoleSpy).toHaveBeenCalledWith('stream-1', userId);
    });
  });

  describe('addModerator', () => {
    it('adds target user when requester owns stream', async () => {
      const stream = createMockStream({ id: 'stream-1', userId: 'owner-1' });
      const targetUser = createMockUser({ id: 'user-1', username: 'helper' });
      const moderator = {
        streamId: 'stream-1',
        userId: 'user-1',
        createdAt: new Date(),
      };

      dbService.stream.findUnique.mockResolvedValue(stream);
      dbService.user.findUnique.mockResolvedValue(targetUser);
      dbService.streamModerator.upsert.mockResolvedValue(moderator);

      await expect(
        service.addModerator('owner-1', 'stream-1', 'helper'),
      ).resolves.toEqual(moderator);
      expect(dbService.user.findUnique).toHaveBeenCalledWith({
        where: { username: 'helper' },
      });
      expect(dbService.streamModerator.upsert).toHaveBeenCalledWith({
        where: { streamId_userId: { streamId: 'stream-1', userId: 'user-1' } },
        update: {},
        create: { streamId: 'stream-1', userId: 'user-1' },
      });
    });

    it('rejects missing stream', async () => {
      dbService.stream.findUnique.mockResolvedValue(null);

      await expect(
        service.addModerator('owner-1', 'missing', 'helper'),
      ).rejects.toThrow('Stream not found');
      expect(dbService.user.findUnique).not.toHaveBeenCalled();
    });

    it('rejects non-owner requester', async () => {
      dbService.stream.findUnique.mockResolvedValue(
        createMockStream({ userId: 'owner-1' }),
      );

      await expect(
        service.addModerator('user-1', 'stream-1', 'helper'),
      ).rejects.toThrow();
      expect(dbService.user.findUnique).not.toHaveBeenCalled();
    });

    it('rejects missing target user', async () => {
      dbService.stream.findUnique.mockResolvedValue(
        createMockStream({ userId: 'owner-1' }),
      );
      dbService.user.findUnique.mockResolvedValue(null);

      await expect(
        service.addModerator('owner-1', 'stream-1', 'missing'),
      ).rejects.toThrow('User not found');
    });

    it('rejects owner as own moderator', async () => {
      dbService.stream.findUnique.mockResolvedValue(
        createMockStream({ userId: 'owner-1' }),
      );
      dbService.user.findUnique.mockResolvedValue(
        createMockUser({ id: 'owner-1', username: 'owner' }),
      );

      await expect(
        service.addModerator('owner-1', 'stream-1', 'owner'),
      ).rejects.toThrow('Cannot moderate own channel');
      expect(dbService.streamModerator.upsert).not.toHaveBeenCalled();
    });
  });

  describe('removeModerator', () => {
    it('removes target moderator when requester owns stream', async () => {
      const deleted = { count: 1 };
      dbService.stream.findUnique.mockResolvedValue(
        createMockStream({ userId: 'owner-1' }),
      );
      dbService.streamModerator.deleteMany.mockResolvedValue(deleted);

      await expect(
        service.removeModerator('owner-1', 'stream-1', 'user-1'),
      ).resolves.toEqual(deleted);
      expect(dbService.streamModerator.deleteMany).toHaveBeenCalledWith({
        where: { streamId: 'stream-1', userId: 'user-1' },
      });
    });

    it('rejects non-owner requester', async () => {
      dbService.stream.findUnique.mockResolvedValue(
        createMockStream({ userId: 'owner-1' }),
      );

      await expect(
        service.removeModerator('user-1', 'stream-1', 'target-1'),
      ).rejects.toThrow();
      expect(dbService.streamModerator.deleteMany).not.toHaveBeenCalled();
    });
  });

  describe('listModerators', () => {
    it('returns moderators when requester owns stream', async () => {
      const moderators = [
        { user: { id: 'user-1', username: 'helper', avatarUrl: null } },
      ] as unknown as StreamModerator[];
      dbService.stream.findUnique.mockResolvedValue(
        createMockStream({ userId: 'owner-1' }),
      );
      dbService.streamModerator.findMany.mockResolvedValue(moderators);

      await expect(
        service.listModerators('owner-1', 'stream-1'),
      ).resolves.toEqual(moderators);
      expect(dbService.streamModerator.findMany).toHaveBeenCalledWith({
        where: { streamId: 'stream-1' },
        select: {
          user: { select: { id: true, username: true, avatarUrl: true } },
        },
      });
    });

    it('rejects missing stream', async () => {
      dbService.stream.findUnique.mockResolvedValue(null);

      await expect(
        service.listModerators('owner-1', 'missing'),
      ).rejects.toThrow('Stream not found');
      expect(dbService.streamModerator.findMany).not.toHaveBeenCalled();
    });
  });
});
