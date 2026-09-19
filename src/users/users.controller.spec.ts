import { Test, TestingModule } from '@nestjs/testing';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { AccessTokenUser } from '../auth/types/current-user.type';
import { UpdateUserDto } from './dtos/update-user.dto';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { StorageService } from '../storage/storage.service';

describe('UsersController', () => {
  let controller: UsersController;
  let usersService: DeepMockProxy<UsersService>;
  let storageService: DeepMockProxy<StorageService>;

  const mockUser: AccessTokenUser = {
    id: 'user-123',
    username: 'testuser',
    email: 'test@example.com',
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    usersService = mockDeep<UsersService>();
    storageService = mockDeep<StorageService>();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: UsersService, useValue: usersService },
        { provide: StorageService, useValue: storageService },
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
      const mockProfile = {
        id: mockUser.id,
        email: 'test@example.com',
        username: mockUser.username,
        avatarUrl: null,
      };
      usersService.getPublicProfile.mockResolvedValue(mockProfile);

      const result = await controller.me(mockUser);

      expect(result).toEqual(mockProfile);
    });

    it('should throw NotFoundException when user profile is not found', async () => {
      usersService.getPublicProfile.mockRejectedValue(
        new NotFoundException('User not found'),
      );

      await expect(controller.me(mockUser)).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateMe', () => {
    it('should update user profile', async () => {
      const dto: UpdateUserDto = { username: 'newusername' };
      const updatedProfile = {
        id: mockUser.id,
        email: 'test@example.com',
        username: 'newusername',
      };
      usersService.updateUser.mockResolvedValue(updatedProfile);

      const result = await controller.updateMe(mockUser, dto);

      expect(result).toEqual(updatedProfile);
    });

    it('should throw NotFoundException when profile does not exist', async () => {
      const dto: UpdateUserDto = { username: 'newusername' };
      usersService.updateUser.mockRejectedValue(
        new NotFoundException('User does not exist'),
      );

      await expect(controller.updateMe(mockUser, dto)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw ConflictException when username is already taken', async () => {
      const dto: UpdateUserDto = { username: 'taken_username' };
      usersService.updateUser.mockRejectedValue(
        new ConflictException('Username is already taken'),
      );

      await expect(controller.updateMe(mockUser, dto)).rejects.toThrow(
        ConflictException,
      );
    });
  });
});
