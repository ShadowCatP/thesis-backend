import { AdminUsersService } from './admin-users.service';
import { DbService } from '../db/db.service';
import { StreamsService } from '../streams/streams.service';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { Test, TestingModule } from '@nestjs/testing';
import { createMockStream, createMockUser } from '../common/utils/test-mocks';

describe('AdminUsersService', () => {
  let service: AdminUsersService;
  let db: DeepMockProxy<DbService>;
  let streamsService: DeepMockProxy<StreamsService>;

  beforeEach(async () => {
    db = mockDeep<DbService>();
    streamsService = mockDeep<StreamsService>();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminUsersService,
        { provide: DbService, useValue: db },
        { provide: StreamsService, useValue: streamsService },
      ],
    }).compile();

    service = module.get<AdminUsersService>(AdminUsersService);
  });

  it('creates test users with streams and returns generated credentials', async () => {
    db.user.create
      .mockResolvedValueOnce(createMockUser({ id: 'user-1' }))
      .mockResolvedValueOnce(createMockUser({ id: 'user-2' }));
    streamsService.getOrCreateForUser
      .mockResolvedValueOnce(createMockStream({ id: 'stream-1' }))
      .mockResolvedValueOnce(createMockStream({ id: 'stream-2' }));

    const result = await service.createTestUsers(2);

    expect(result).toHaveLength(2);
    expect(result[0]?.id).toBe('user-1');
    expect(result[0]?.streamId).toBe('stream-1');
    expect(result[1]?.id).toBe('user-2');
    expect(result[1]?.streamId).toBe('stream-2');
    for (const user of result) {
      expect(user.email).toMatch(/^test_[a-f0-9]{8}@test\.com$/);
      expect(user.username).toMatch(/^test_[a-f0-9]{8}$/);
      expect(user.password).toMatch(/^[a-f0-9]{12}$/);
    }
    expect(db.user.create).toHaveBeenCalledTimes(2);
    const firstCreateCall = db.user.create.mock.calls[0]?.[0] as {
      data: { isTestUser: boolean };
    };
    expect(firstCreateCall.data.isTestUser).toBe(true);
  });

  it('lists only test users with selected fields', async () => {
    const users = [createMockUser({ id: 'user-1', username: 'test_user' })];
    db.user.findMany.mockResolvedValue(users);

    await expect(service.listTestUsers()).resolves.toBe(users);
    expect(db.user.findMany).toHaveBeenCalledWith({
      where: { isTestUser: true },
      select: { id: true, email: true, username: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
  });

  it('deletes only requested test users', async () => {
    db.user.deleteMany.mockResolvedValue({ count: 1 });

    await expect(
      service.deleteTestUsers(['user-1', 'user-2']),
    ).resolves.toEqual({ count: 1 });
    expect(db.user.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ['user-1', 'user-2'] }, isTestUser: true },
    });
  });
});
