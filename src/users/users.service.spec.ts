import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service';
import { DbService } from '../db/db.service';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { User } from '@prisma/client';
import { UpdateUserDto } from './dtos/update-user.dto';

export function createMockUser(overrides?: Partial<User>): User {
  return {
    id: 'user-123',
    email: 'test@example.com',
    username: 'testuser',
    password: 'hashed-password',
    refreshTokenHash: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('UsersService', () => {
  let service: UsersService;
  let dbService: DeepMockProxy<DbService>;

  beforeEach(async () => {
    jest.clearAllMocks();
    dbService = mockDeep<DbService>();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: DbService,
          useValue: dbService,
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findByEmail', () => {
    it('should return a user by email', async () => {
      const mockUser = createMockUser();
      dbService.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.findByEmail(mockUser.email);

      expect(dbService.user.findUnique).toHaveBeenCalledWith({
        where: { email: mockUser.email },
      });
      expect(result).toEqual(mockUser);
    });

    it('should return null if user is not found by email', async () => {
      dbService.user.findUnique.mockResolvedValue(null);

      const result = await service.findByEmail('notfound@example.com');

      expect(dbService.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'notfound@example.com' },
      });
      expect(result).toBeNull();
    });
  });

  describe('findByUsername', () => {
    it('should return a user by username', async () => {
      const mockUser = createMockUser();
      dbService.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.findByUsername(mockUser.username);

      expect(dbService.user.findUnique).toHaveBeenCalledWith({
        where: { username: mockUser.username },
      });
      expect(result).toEqual(mockUser);
    });

    it('should return null if user is not found by username', async () => {
      dbService.user.findUnique.mockResolvedValue(null);

      const result = await service.findByUsername('nonexistent');

      expect(dbService.user.findUnique).toHaveBeenCalledWith({
        where: { username: 'nonexistent' },
      });
      expect(result).toBeNull();
    });
  });

  describe('getPublicProfile', () => {
    it('should return user public profile fields', async () => {
      const publicUser = {
        id: 'user-123',
        email: 'test@example.com',
        username: 'testuser',
      };
      dbService.user.findUnique.mockResolvedValue(publicUser as User);

      const result = await service.getPublicProfile(publicUser.id);

      expect(dbService.user.findUnique).toHaveBeenCalledWith({
        where: { id: publicUser.id },
        select: { id: true, email: true, username: true },
      });
      expect(result).toEqual(publicUser);
    });

    it('should throw NotFoundException if user is not found', async () => {
      dbService.user.findUnique.mockResolvedValue(null);

      await expect(service.getPublicProfile('invalid-id')).rejects.toThrow(
        NotFoundException,
      );
      expect(dbService.user.findUnique).toHaveBeenCalledWith({
        where: { id: 'invalid-id' },
        select: { id: true, email: true, username: true },
      });
    });
  });

  describe('findById', () => {
    it('should return a user by id', async () => {
      const mockUser = createMockUser();
      dbService.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.findById(mockUser.id);

      expect(dbService.user.findUnique).toHaveBeenCalledWith({
        where: { id: mockUser.id },
      });
      expect(result).toEqual(mockUser);
    });

    it('should return null if user is not found by id', async () => {
      dbService.user.findUnique.mockResolvedValue(null);

      const result = await service.findById('nonexistent');

      expect(dbService.user.findUnique).toHaveBeenCalledWith({
        where: { id: 'nonexistent' },
      });
      expect(result).toBeNull();
    });
  });

  describe('create', () => {
    it('should create and return a new user', async () => {
      const createInput = {
        email: 'new@example.com',
        username: 'newuser',
        password: 'hashed-password',
      };
      const mockCreatedUser = createMockUser({
        ...createInput,
        id: 'user-new',
      });
      dbService.user.create.mockResolvedValue(mockCreatedUser);

      const result = await service.create(createInput);

      expect(dbService.user.create).toHaveBeenCalledWith({ data: createInput });
      expect(result).toEqual(mockCreatedUser);
    });
  });

  describe('updateRefreshTokenHash', () => {
    it('should update refresh token hash for user', async () => {
      const mockUser = createMockUser({ refreshTokenHash: 'new-hash' });
      dbService.user.update.mockResolvedValue(mockUser);

      const result = await service.updateRefreshTokenHash(
        mockUser.id,
        mockUser.refreshTokenHash,
      );

      expect(dbService.user.update).toHaveBeenCalledWith({
        where: { id: mockUser.id },
        data: { refreshTokenHash: mockUser.refreshTokenHash },
      });
      expect(result).toEqual(mockUser);
    });

    it('should allow setting refreshTokenHash to null', async () => {
      const mockUser = createMockUser({ refreshTokenHash: null });
      dbService.user.update.mockResolvedValue(mockUser);

      const result = await service.updateRefreshTokenHash(mockUser.id, null);

      expect(dbService.user.update).toHaveBeenCalledWith({
        where: { id: mockUser.id },
        data: { refreshTokenHash: null },
      });
      expect(result).toEqual(mockUser);
    });
  });

  describe('updateUser', () => {
    it('should update user when username is not provided in dto', async () => {
      const dto: UpdateUserDto = {};
      const updatedUser = {
        id: 'user-123',
        email: 'test@example.com',
        username: 'testuser',
      };
      dbService.user.update.mockResolvedValue(updatedUser as User);

      const result = await service.updateUser(updatedUser.id, dto);

      expect(dbService.user.findUnique).not.toHaveBeenCalled();
      expect(dbService.user.update).toHaveBeenCalledWith({
        where: { id: updatedUser.id },
        data: dto,
        select: { id: true, email: true, username: true },
      });
      expect(result).toEqual(updatedUser);
    });

    it('should throw NotFoundException if user to update does not exist', async () => {
      const dto: UpdateUserDto = { username: 'new_name' };

      dbService.user.findUnique.mockResolvedValue(null);
      dbService.user.update.mockRejectedValue(
        new NotFoundException('User not found'),
      );

      await expect(service.updateUser('non-existent-id', dto)).rejects.toThrow(
        NotFoundException,
      );

      expect(dbService.user.update).toHaveBeenCalledWith({
        where: { id: 'non-existent-id' },
        data: dto,
        select: { id: true, email: true, username: true },
      });
    });

    it('should throw ConflictException if desired username belongs to another user', async () => {
      const dto: UpdateUserDto = { username: 'taken_username' };
      const otherUser = createMockUser({
        id: 'other-user',
        username: 'taken_username',
      });
      dbService.user.findUnique.mockResolvedValue(otherUser);

      await expect(service.updateUser('user-123', dto)).rejects.toThrow(
        ConflictException,
      );

      expect(dbService.user.findUnique).toHaveBeenCalledWith({
        where: { username: otherUser.username },
      });
      expect(dbService.user.update).not.toHaveBeenCalled();
    });

    it('should update user when username is taken by the current user (self-update)', async () => {
      const dto: UpdateUserDto = { username: 'current_username' };
      const currentUser = createMockUser({
        id: 'user-123',
        username: 'current_username',
      });
      const updatedUser = {
        id: 'user-123',
        email: 'test@example.com',
        username: 'current_username',
      };

      dbService.user.findUnique.mockResolvedValue(currentUser);
      dbService.user.update.mockResolvedValue(updatedUser as User);

      const result = await service.updateUser(currentUser.id, dto);

      expect(dbService.user.findUnique).toHaveBeenCalledWith({
        where: { username: currentUser.username },
      });
      expect(dbService.user.update).toHaveBeenCalledWith({
        where: { id: currentUser.id },
        data: dto,
        select: { id: true, email: true, username: true },
      });
      expect(result).toEqual(updatedUser);
    });

    it('should update user when username is available', async () => {
      const dto: UpdateUserDto = { username: 'new_available_name' };
      const updatedUser = {
        id: 'user-123',
        email: 'test@example.com',
        username: 'new_available_name',
      };

      dbService.user.findUnique.mockResolvedValue(null);
      dbService.user.update.mockResolvedValue(updatedUser as User);

      const result = await service.updateUser(updatedUser.id, dto);

      expect(dbService.user.findUnique).toHaveBeenCalledWith({
        where: { username: 'new_available_name' },
      });
      expect(dbService.user.update).toHaveBeenCalledWith({
        where: { id: updatedUser.id },
        data: dto,
        select: { id: true, email: true, username: true },
      });
      expect(result).toEqual(updatedUser);
    });
  });
});
