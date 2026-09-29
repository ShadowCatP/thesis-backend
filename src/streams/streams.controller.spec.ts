import { Test, TestingModule } from '@nestjs/testing';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import {
  createMockAccessTokenUser,
  createMockStream,
} from '../common/utils/test-mocks';
import { HookStreamUpdateDto, UpdateStreamDto } from './dtos/update-stream.dto';
import { ValidateStreamKeyDto } from './dtos/validate-stream-key.dto';
import { StreamHookGuard } from './guards/stream-hook.guard';
import { ModerationService } from './moderation.service';
import { StreamsController } from './streams.controller';
import { StreamsService } from './streams.service';
import { ViewerService } from './viewer.service';

describe('StreamsController', () => {
  let controller: StreamsController;
  let streamsService: DeepMockProxy<StreamsService>;
  let viewerService: DeepMockProxy<ViewerService>;
  let moderationService: DeepMockProxy<ModerationService>;

  const mockUser = createMockAccessTokenUser();

  beforeEach(async () => {
    jest.clearAllMocks();
    streamsService = mockDeep<StreamsService>();
    viewerService = mockDeep<ViewerService>();
    moderationService = mockDeep<ModerationService>();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [StreamsController],
      providers: [
        {
          provide: StreamsService,
          useValue: streamsService,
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
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(OptionalJwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(StreamHookGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<StreamsController>(StreamsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('validateKey', () => {
    it('should call validatePublishStream on StreamsService', async () => {
      const dto: ValidateStreamKeyDto = {
        action: 'publish',
        path: 'stream-1',
        token: 'secret-key',
      };
      streamsService.validatePublishStream.mockResolvedValue(undefined);

      const result = await controller.validateKey(dto);

      expect(streamsService.validatePublishStream).toHaveBeenCalledWith(dto);
      expect(result).toBeUndefined();
    });
  });

  describe('getMyStream', () => {
    it('should call getOrCreateForUser with authenticated user id', async () => {
      const mockStream = createMockStream({ userId: mockUser.id });
      streamsService.getOrCreateForUser.mockResolvedValue(mockStream);

      const result = await controller.getMyStream(mockUser);

      expect(streamsService.getOrCreateForUser).toHaveBeenCalledWith(
        mockUser.id,
      );
      expect(result).toEqual(mockStream);
    });
  });

  describe('rotateKey', () => {
    it('should call rotateKey with authenticated user id', async () => {
      const mockStream = createMockStream({
        userId: mockUser.id,
        streamKey: 'new-key',
      });
      streamsService.rotateKey.mockResolvedValue(mockStream);

      const result = await controller.rotateKey(mockUser);

      expect(streamsService.rotateKey).toHaveBeenCalledWith(mockUser.id);
      expect(result).toEqual(mockStream);
    });
  });

  describe('setOnline', () => {
    it('should call setLive with path and true', async () => {
      const dto: HookStreamUpdateDto = { path: 'stream-1' };
      streamsService.setLive.mockResolvedValue(undefined);

      const result = await controller.setOnline(dto);

      expect(streamsService.setLive).toHaveBeenCalledWith('stream-1', true);
      expect(result).toBeUndefined();
    });
  });

  describe('setOffline', () => {
    it('should call setLive with path and false', async () => {
      const dto: HookStreamUpdateDto = { path: 'stream-1' };
      streamsService.setLive.mockResolvedValue(undefined);

      const result = await controller.setOffline(dto);

      expect(streamsService.setLive).toHaveBeenCalledWith('stream-1', false);
      expect(result).toBeUndefined();
    });
  });

  describe('getPublic', () => {
    it('should return all public streams', async () => {
      const mockStreams = [
        {
          id: '1',
          title: 'Stream 1',
          isLive: true,
          category: {
            id: 'category-1',
            slug: 'category-1',
            name: 'Category 1',
          },
          user: { id: 'user-1', username: 'user1', avatarUrl: null },
          viewerCount: 1,
        },
      ];
      streamsService.getPublic.mockResolvedValue(mockStreams);

      const result = await controller.getPublic();

      expect(streamsService.getPublic).toHaveBeenCalledWith(undefined);
      expect(result).toEqual(mockStreams);
    });

    it('should pass category slug query param to service', async () => {
      streamsService.getPublic.mockResolvedValue([]);

      await controller.getPublic('music');

      expect(streamsService.getPublic).toHaveBeenCalledWith('music');
    });
  });

  describe('getPublicById', () => {
    it('should call getPublicById with id and user.id when user is present', async () => {
      const mockResponse = {
        id: 'stream-1',
        title: 'Title',
        isLive: true,
        category: null,
        user: { id: 'user-123', username: 'user1', avatarUrl: null },
        isOwner: true,
        isModerator: false,
        ownerId: 'user-123',
        isFollowing: false,
        followerCount: 5,
        viewerCount: 1,
      };
      streamsService.getPublicById.mockResolvedValue(mockResponse);

      const result = await controller.getPublicById('stream-1', mockUser);

      expect(streamsService.getPublicById).toHaveBeenCalledWith(
        'stream-1',
        mockUser.id,
      );
      expect(result).toEqual(mockResponse);
    });

    it('should call getPublicById with id and undefined when user is null', async () => {
      const mockResponse = {
        id: 'stream-1',
        title: 'Title',
        isLive: true,
        category: null,
        user: { id: 'user-123', username: 'user1', avatarUrl: null },
        isOwner: false,
        isModerator: true,
        ownerId: 'user-123',
        isFollowing: true,
        followerCount: 5,
        viewerCount: 1,
      };
      streamsService.getPublicById.mockResolvedValue(mockResponse);

      const result = await controller.getPublicById('stream-1', null);

      expect(streamsService.getPublicById).toHaveBeenCalledWith(
        'stream-1',
        undefined,
      );
      expect(result).toEqual(mockResponse);
    });
  });

  describe('updateStream', () => {
    it('should call updateStream with user id, stream id, and dto', async () => {
      const dto: UpdateStreamDto = { title: 'Updated Title' };
      const mockStream = createMockStream({
        userId: mockUser.id,
        title: 'Updated Title',
      });
      streamsService.updateStream.mockResolvedValue(mockStream);

      const result = await controller.updateStream('stream-1', dto, mockUser);

      expect(streamsService.updateStream).toHaveBeenCalledWith(
        mockUser.id,
        'stream-1',
        dto,
      );
      expect(result).toEqual(mockStream);
    });
  });
});
