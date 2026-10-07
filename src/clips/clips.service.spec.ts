import { Test, TestingModule } from '@nestjs/testing';
import { ClipsService } from './clips.service';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { DbService } from '../db/db.service';
import { StorageService } from '../storage/storage.service';
import { ConfigService } from '@nestjs/config';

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
});
