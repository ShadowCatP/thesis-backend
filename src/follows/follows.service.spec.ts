import { Test, TestingModule } from '@nestjs/testing';
import { FollowsService } from './follows.service';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { DbService } from '../db/db.service';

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
});
