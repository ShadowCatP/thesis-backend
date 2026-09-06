import { Test, TestingModule } from '@nestjs/testing';
import { StreamsController } from './streams.controller';
import { StreamsService } from './streams.service';
import { StreamHookGuard } from './guards/stream-hook.guard';

describe('StreamsController', () => {
  let controller: StreamsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [StreamsController],
      providers: [
        {
          provide: StreamsService,
          useValue: {
            validatePublishStream: jest.fn(),
            getOrCreateForUser: jest.fn(),
            rotateKey: jest.fn(),
          },
        },
      ],
    })
      .overrideGuard(StreamHookGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<StreamsController>(StreamsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
