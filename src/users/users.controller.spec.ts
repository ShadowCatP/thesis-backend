import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UpdateUserDto } from './dtos/update-user.dto';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { FollowsService } from '../follows/follows.service';
import {
  createMockAccessTokenUser,
  createMockFollow,
} from '../common/utils/test-mocks';
import { pickRandomUserColor } from '../common/constants';

describe('UsersController', () => {
  let controller: UsersController;
  let usersService: DeepMockProxy<UsersService>;
  let followsService: DeepMockProxy<FollowsService>;

  beforeEach(async () => {
    jest.clearAllMocks();
    usersService = mockDeep<UsersService>();
    followsService = mockDeep<FollowsService>();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: UsersService, useValue: usersService },
        { provide: FollowsService, useValue: followsService },
      ],
      controllers: [UsersController],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<UsersController>(UsersController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('me', () => {
    it('should return user profile', async () => {
      const mockUser = createMockAccessTokenUser();
      const mockProfile = {
        id: mockUser.id,
        email: 'test@example.com',
        username: mockUser.username,
        avatarUrl: null,
        isAdmin: false,
        color: pickRandomUserColor(),
      };
      usersService.getPublicProfile.mockResolvedValue(mockProfile);

      const result = await controller.me(mockUser);

      expect(result).toEqual(mockProfile);
    });

    it('should throw NotFoundException when user profile is not found', async () => {
      const mockUser = createMockAccessTokenUser();
      usersService.getPublicProfile.mockRejectedValue(
        new NotFoundException('User not found'),
      );

      await expect(controller.me(mockUser)).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateMe', () => {
    it('should update user profile', async () => {
      const mockUser = createMockAccessTokenUser();
      const dto: UpdateUserDto = { username: 'newusername' };
      const updatedProfile = {
        id: mockUser.id,
        email: 'test@example.com',
        username: 'newusername',
        avatarUrl: null,
        color: '#ffffff',
      };
      usersService.updateUser.mockResolvedValue(updatedProfile);

      const result = await controller.updateMe(mockUser, dto);

      expect(result).toEqual(updatedProfile);
    });

    it('should throw NotFoundException when profile does not exist', async () => {
      const mockUser = createMockAccessTokenUser();
      const dto: UpdateUserDto = { username: 'newusername' };
      usersService.updateUser.mockRejectedValue(
        new NotFoundException('User does not exist'),
      );

      await expect(controller.updateMe(mockUser, dto)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw ConflictException when username is already taken', async () => {
      const mockUser = createMockAccessTokenUser();
      const dto: UpdateUserDto = { username: 'taken_username' };
      usersService.updateUser.mockRejectedValue(
        new ConflictException('Username is already taken'),
      );

      await expect(controller.updateMe(mockUser, dto)).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('deleteMe', () => {
    it('should delete the authenticated user', async () => {
      const mockUser = createMockAccessTokenUser({ id: 'user-1' });
      const deletedUser = { id: 'user-1' };
      usersService.deleteUser.mockResolvedValue(deletedUser as never);

      const result = await controller.deleteMe(mockUser);

      expect(usersService.deleteUser).toHaveBeenCalledWith('user-1');
      expect(result).toEqual(deletedUser);
    });
  });

  describe('followUser', () => {
    it('should follow existing user', async () => {
      const mockUser = createMockAccessTokenUser({ id: 'user-1' });
      const mockFollow = createMockFollow();
      followsService.follow.mockResolvedValue(mockFollow);

      const result = await controller.followUser(mockUser, 'user-2');

      expect(followsService.follow).toHaveBeenCalledTimes(1);
      expect(followsService.follow).toHaveBeenCalledWith('user-1', 'user-2');
      expect(result).toEqual(mockFollow);
    });
  });

  describe('unfollowUser', () => {
    it('should unfollow existing user', async () => {
      const mockUser = createMockAccessTokenUser({ id: 'user-1' });
      const mockUnfollow = { count: 1 };
      followsService.unfollow.mockResolvedValue(mockUnfollow);

      const result = await controller.unfollowUser(mockUser, 'user-2');

      expect(followsService.unfollow).toHaveBeenCalledTimes(1);
      expect(followsService.unfollow).toHaveBeenCalledWith('user-1', 'user-2');
      expect(result).toEqual(mockUnfollow);
    });
  });

  describe('getFollowingUsers', () => {
    it('should return following users', async () => {
      const mockUser = createMockAccessTokenUser({ id: 'user-1' });
      const mockFollowingUsers = [
        {
          id: 'stream-1',
          isLive: true,
          viewerCount: 1,
          user: {
            id: 'user-2',
            username: 'user-2',
            avatarUrl: null,
            color: '#ffffff',
          },
        },
      ];
      followsService.getFollowedStreams.mockResolvedValue(mockFollowingUsers);

      const result = await controller.getFollowingUsers(mockUser);

      expect(followsService.getFollowedStreams).toHaveBeenCalledWith('user-1');
      expect(result).toEqual(mockFollowingUsers);
    });
  });
});
