import { Test, TestingModule } from '@nestjs/testing';
import { ClipsService } from './clips.service';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { DbService } from '../db/db.service';
import { StorageService } from '../storage/storage.service';
import { ConfigService } from '@nestjs/config';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { createMockStream } from '../common/utils/test-mocks';

describe('ClipsService', () => {
  let service: ClipsService;
  let dbService: DeepMockProxy<DbService>;
  let storageService: DeepMockProxy<StorageService>;
  let configService: DeepMockProxy<ConfigService>;

  beforeEach(async () => {
    jest.clearAllMocks();
    dbService = mockDeep();
    storageService = mockDeep();
    configService = mockDeep();
    configService.getOrThrow.mockReturnValue('http://localhost:8000/hls');

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ClipsService,
        { provide: DbService, useValue: dbService },
        { provide: StorageService, useValue: storageService },
        { provide: ConfigService, useValue: configService },
      ],
    }).compile();

    service = module.get<ClipsService>(ClipsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createClip', () => {
    it.each([
      [0, 0],
      [10, 10],
      [61, 0],
      [0, 10],
    ])(
      'should reject invalid range %s to %s seconds behind live edge',
      async (startOffsetSec, endOffsetSec) => {
        await expect(
          service.createClip(
            'stream-1',
            'user-1',
            'Clip',
            startOffsetSec,
            endOffsetSec,
          ),
        ).rejects.toThrow(BadRequestException);
        expect(dbService.stream.findUnique).not.toHaveBeenCalled();
      },
    );

    it('should reject when stream does not exist', async () => {
      dbService.stream.findUnique.mockResolvedValue(null);

      await expect(
        service.createClip('stream-1', 'user-1', 'Clip', 10, 0),
      ).rejects.toThrow(NotFoundException);
    });

    it('should reject when stream is not live', async () => {
      dbService.stream.findUnique.mockResolvedValue(createMockStream());

      await expect(
        service.createClip('stream-1', 'user-1', 'Clip', 10, 0),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject when HLS playlist has no buffered segments', async () => {
      dbService.stream.findUnique.mockResolvedValue(
        createMockStream({ isLive: true }),
      );
      const fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(new Response(''));

      await expect(
        service.createClip('stream-1', 'user-1', 'Clip', 10, 0),
      ).rejects.toThrow('Not enough buffered video to create a clip yet');

      expect(storageService.uploadClip).not.toHaveBeenCalled();
      fetchSpy.mockRestore();
    });
  });

  describe('listForStream', () => {
    it('should return clips using newest-first ordering and creator username', async () => {
      const clips = [{ id: 'clip-1', streamId: 'stream-1' }];
      dbService.clip.findMany.mockResolvedValue(clips as never);

      await expect(service.listForStream('stream-1')).resolves.toEqual(clips);
      expect(dbService.clip.findMany).toHaveBeenCalledWith({
        where: { streamId: 'stream-1' },
        orderBy: { createdAt: 'desc' },
        include: { creator: { select: { username: true } } },
      });
    });
  });

  describe('deleteClip', () => {
    it('should reject when clip does not exist', async () => {
      dbService.clip.findUnique.mockResolvedValue(null);

      await expect(service.deleteClip('user-1', 'clip-1')).rejects.toThrow(
        NotFoundException,
      );
      expect(dbService.clip.delete).not.toHaveBeenCalled();
    });

    it('should reject users who are neither creator nor stream owner', async () => {
      dbService.clip.findUnique.mockResolvedValue({
        creatorId: 'creator-1',
        stream: { userId: 'owner-1' },
      } as never);

      await expect(service.deleteClip('other-user', 'clip-1')).rejects.toThrow(
        ForbiddenException,
      );
      expect(dbService.clip.delete).not.toHaveBeenCalled();
    });

    it.each(['creator-1', 'owner-1'])(
      'should allow deletion by %s',
      async (requesterId) => {
        const clip = {
          id: 'clip-1',
          creatorId: 'creator-1',
          stream: { userId: 'owner-1' },
        };
        dbService.clip.findUnique.mockResolvedValue(clip as never);
        dbService.clip.delete.mockResolvedValue(clip as never);

        await expect(
          service.deleteClip(requesterId, 'clip-1'),
        ).resolves.toEqual(clip);
        expect(dbService.clip.delete).toHaveBeenCalledWith({
          where: { id: 'clip-1' },
        });
      },
    );
  });
});
