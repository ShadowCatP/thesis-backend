import type { Follow, Stream, StreamCategory, User } from '@prisma/client';
import type { AccessTokenUser } from '../../auth/types/current-user.type';
import { pickRandomUserColor } from '../constants';

type MockStream = Stream & {
  user?: { id: string; username: string; avatarUrl: string | null };
  category?: { id: string; slug: string; name: string } | null;
};

export function createMockAccessTokenUser(
  overrides?: Partial<AccessTokenUser>,
): AccessTokenUser {
  return {
    id: 'user-123',
    username: 'testuser',
    email: 'test@example.com',
    ...overrides,
  };
}

export function createMockUser(overrides?: Partial<User>): User {
  return {
    id: 'user-123',
    email: 'test@example.com',
    username: 'testuser',
    avatarUrl: null,
    password: 'hashed-password',
    refreshTokenHash: null,
    isAdmin: false,
    isTestUser: true,
    color: pickRandomUserColor(),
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
    thumbnailUrl: null,
    isLive: false,
    isAgeRestricted: false,
    userId: 'user-123',
    isBanned: false,
    banReason: null,
    bannedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    categoryId: null,
    ...overrides,
  };
}

export function createMockCategory(
  overrides?: Partial<StreamCategory>,
): StreamCategory;
export function createMockCategory(
  overrides?: Partial<StreamCategory>[],
): StreamCategory[];
export function createMockCategory(
  overrides: Partial<StreamCategory> | Partial<StreamCategory>[] = {},
): StreamCategory | StreamCategory[] {
  if (Array.isArray(overrides)) {
    return overrides.map((categoryOverrides, index) =>
      createMockCategory({
        id: `category-${index + 1}`,
        ...categoryOverrides,
      }),
    );
  }

  return {
    id: 'category-1',
    slug: 'category-1',
    name: 'Category 1',
    imageUrl: null,
    createdAt: new Date(),
    ...overrides,
  };
}
