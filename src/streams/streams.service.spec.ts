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
import { Stream } from '@prisma/client';

type MockStream = Stream & {
  user?: { username: string };
};

export function createMockStream(overrides?: Partial<MockStream>): MockStream;
export function createMockStream(
  overrides: Partial<MockStream>[],
): MockStream[];
export function createMockStream(
  overrides: Partial<MockStream> | Partial<MockStream>[] = {},
): MockStream | MockStream[] {
  if (Array.isArray(overrides)) {
    return overrides.map((streamOverrides) =>
      createMockStream(streamOverrides),
    );
  }

  return {
    id: 'stream-1',
    streamKey: 'valid-key',
    title: 'Test Stream',
    isLive: false,
    userId: 'user-123',
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('StreamsService', () => {
  let service: StreamsService;
  let dbService: DeepMockProxy<DbService>;

  beforeEach(async () => {
    jest.clearAllMocks();
    dbService = mockDeep<DbService>();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StreamsService,
        {
          provide: DbService,
          useValue: dbService,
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
          user: { username: 'user1' },
        },
        {
          id: '2',
          streamKey: 'stream-key-2',
          title: 'Stream 2',
          isLive: false,
          userId: 'user-2',
          user: { username: 'user2' },
        },
      ]);

      dbService.stream.findMany.mockResolvedValue(mockStreams);

      const result = await service.getPublic();

      expect(result).toEqual(mockStreams);
    });
  });

  describe('getPublicById', () => {
    it('should throw NotFoundException when stream does not exist', async () => {
      dbService.stream.findUnique.mockResolvedValue(null);

      await expect(service.getPublicById('123')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should return public fields with isOwner true when viewerId matches userId', async () => {
      const mockStream = createMockStream({
        id: 'stream-1',
        title: 'Title',
        isLive: true,
        userId: 'user-123',
        user: { username: 'host' },
      });
      dbService.stream.findUnique.mockResolvedValue({
        id: mockStream.id,
        title: mockStream.title,
        isLive: mockStream.isLive,
        userId: mockStream.userId,
        user: mockStream.user,
      } as never);

      const result = await service.getPublicById(
        mockStream.id,
        mockStream.userId,
      );

      expect(result).toEqual({
        id: mockStream.id,
        title: mockStream.title,
        isLive: mockStream.isLive,
        user: mockStream.user,
        isOwner: true,
      });
    });

    it('should return public fields with isOwner false when viewerId does not match userId', async () => {
      const mockStream = createMockStream({
        id: 'stream-1',
        title: 'Title',
        isLive: true,
        userId: 'user-123',
        user: { username: 'host' },
      });
      dbService.stream.findUnique.mockResolvedValue({
        id: mockStream.id,
        title: mockStream.title,
        isLive: mockStream.isLive,
        userId: mockStream.userId,
        user: mockStream.user,
      } as never);

      const result = await service.getPublicById(mockStream.id, 'user-321');

      expect(result).toEqual({
        id: mockStream.id,
        title: mockStream.title,
        isLive: mockStream.isLive,
        user: mockStream.user,
        isOwner: false,
      });
    });
  });

  describe('getOrCreateForUser', () => {
    it('should return existing stream if it already exists', async () => {
      const mockStream = createMockStream();
      dbService.stream.findUnique.mockResolvedValue(mockStream);

      const result = await service.getOrCreateForUser(mockStream.userId);

      expect(result).toEqual(mockStream);
      expect(dbService.stream.create.mock.calls).toHaveLength(0);
    });

    it('should create and return a new stream if it does not existing for the user', async () => {
      const userId = 'user-123';
      const mockStream = createMockStream({ userId });

      dbService.stream.findUnique.mockResolvedValue(null);
      dbService.stream.create.mockResolvedValue(mockStream);

      const result = await service.getOrCreateForUser(userId);

      expect(result).toEqual(mockStream);
      expect(dbService.stream.create.mock.calls).toHaveLength(1);

      const createArgs = dbService.stream.create.mock.calls[0]?.[0];
      expect(createArgs?.data.userId).toBe(userId);
      expect(createArgs?.data.streamKey).toMatch(/^[a-f0-9]{48}$/);
    });
  });

  describe('rotateKey', () => {
    it('should upsert the stream with a new 48-character hex streamKey', async () => {
      const mockStream = createMockStream({
        userId: 'user-123',
        streamKey: 'new-key',
      });
      dbService.stream.upsert.mockResolvedValue(mockStream);

      const result = await service.rotateKey('user-123');

      expect(dbService.stream.upsert.mock.calls).toHaveLength(1);

      const upsertArgs = dbService.stream.upsert.mock.calls[0]?.[0];
      expect(upsertArgs?.where).toEqual({ userId: 'user-123' });
      expect(upsertArgs?.update.streamKey).toMatch(/^[a-f0-9]{48}$/);
      expect(upsertArgs?.create).toEqual({
        userId: 'user-123',
        streamKey: upsertArgs?.update.streamKey,
      });
      expect(result).toEqual(mockStream);
    });
  });

  describe('setLive', () => {
    it('should do nothing if stream is not found', async () => {
      dbService.stream.findUnique.mockResolvedValue(null);

      await service.setLive('stream-1', true);

      expect(dbService.stream.update.mock.calls).toHaveLength(0);
    });

    it('should update isLive status if stream exists', async () => {
      dbService.stream.findUnique.mockResolvedValue(createMockStream());

      await service.setLive('stream-1', true);

      expect(dbService.stream.update.mock.calls).toHaveLength(1);
      expect(dbService.stream.update.mock.calls[0]?.[0]).toEqual({
        where: { id: 'stream-1' },
        data: { isLive: true },
      });
    });
  });

  describe('updateStream', () => {
    it('should throw NotFoundException if stream does not exist', async () => {
      dbService.stream.findUnique.mockResolvedValue(null);

      await expect(
        service.updateStream('user-123', 'stream-1', { title: 'New Title' }),
      ).rejects.toThrow(NotFoundException);
      expect(dbService.stream.update.mock.calls).toHaveLength(0);
    });

    it('should throw NotFoundException if user is not the stream owner', async () => {
      dbService.stream.findUnique.mockResolvedValue(
        createMockStream({ userId: 'owner-user' }),
      );

      await expect(
        service.updateStream('wrong-user', 'stream-1', { title: 'New Title' }),
      ).rejects.toThrow(NotFoundException);
      expect(dbService.stream.update.mock.calls).toHaveLength(0);
    });

    it('should update and return stream if user is owner', async () => {
      const dto = { title: 'New Stream Title' };
      const updatedStream = createMockStream(dto);

      dbService.stream.findUnique.mockResolvedValue(createMockStream());
      dbService.stream.update.mockResolvedValue(updatedStream);

      const result = await service.updateStream('user-123', 'stream-1', dto);

      expect(dbService.stream.update.mock.calls[0]?.[0]).toEqual({
        where: { id: 'stream-1' },
        data: dto,
      });
      expect(result).toEqual(updatedStream);
    });
  });
});
