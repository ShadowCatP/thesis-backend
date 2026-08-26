import { Test, TestingModule } from '@nestjs/testing';
import { StreamsService } from './streams.service';
import { DbService } from '../db/db.service';

describe('StreamsService', () => {
  let service: StreamsService;

  const mockDbService = {
    stream: {
      findUnique: jest.fn(),
      create: jest.fn(),
      upsert: jest.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StreamsService,
        {
          provide: DbService,
          useValue: mockDbService,
        },
      ],
    }).compile();

    service = module.get<StreamsService>(StreamsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
