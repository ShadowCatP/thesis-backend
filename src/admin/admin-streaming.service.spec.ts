import type { DebugVideo } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { Readable } from 'node:stream';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { AdminStreamingService } from './admin-streaming.service';
import { DbService } from '../db/db.service';
import { StorageService } from '../storage/storage.service';
import { createMockStream } from '../common/utils/test-mocks';

describe('AdminStreamingService', () => {
  let service: AdminStreamingService;
  let db: DeepMockProxy<DbService>;
  let storageService: DeepMockProxy<StorageService>;
  let configService: DeepMockProxy<ConfigService>;

  beforeEach(async () => {
    db = mockDeep<DbService>();
    storageService = mockDeep<StorageService>();
    configService = mockDeep<ConfigService>();
    configService.getOrThrow.mockReturnValue('rtmp://mediamtx');

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminStreamingService,
        { provide: ConfigService, useValue: configService },
        { provide: DbService, useValue: db },
        { provide: StorageService, useValue: storageService },
      ],
    }).compile();

    service = module.get<AdminStreamingService>(AdminStreamingService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('uploads video to storage and creates database record', async () => {
    const file = {
      fieldname: 'file',
      originalname: 'debug-video.mp4',
      encoding: '7bit',
      buffer: Buffer.from('video'),
      mimetype: 'video/mp4',
      size: 5,
      destination: '/tmp',
      filename: 'debug-video.mp4',
      path: '/tmp/debug-video.mp4',
      stream: Readable.from(Buffer.from('video')),
    };
    const record: DebugVideo = {
      id: 'video-1',
      name: 'Demo',
      storageKey: 'key-1',
      createdAt: new Date(),
    };
    storageService.uploadDebugVideo.mockResolvedValue('key-1');
    db.debugVideo.create.mockResolvedValue(record);

    await expect(service.uploadVideo('Demo', file)).resolves.toBe(record);
    const uploadCall = storageService.uploadDebugVideo.mock.calls[0];
    expect(uploadCall[0]).toEqual(expect.any(String));
    expect(uploadCall.slice(1)).toEqual([file.buffer, file.mimetype, 'mp4']);
    const createCall = db.debugVideo.create.mock.calls[0]?.[0] as {
      data: { id: string; name: string; storageKey: string };
    };
    expect(createCall.data.id).toEqual(expect.any(String));
    expect(createCall.data.name).toBe('Demo');
    expect(createCall.data.storageKey).toBe('key-1');
  });

  it('lists videos and streams', async () => {
    const videos: DebugVideo[] = [
      {
        id: 'video-1',
        name: 'Demo',
        storageKey: 'key-1',
        createdAt: new Date(),
      },
    ];
    const streams = [createMockStream({ id: 'stream-1' })];
    db.debugVideo.findMany.mockResolvedValue(videos);
    db.stream.findMany.mockResolvedValue(streams);

    await expect(service.listVideos()).resolves.toBe(videos);
    await expect(service.getStreams()).resolves.toBe(streams);
    expect(db.debugVideo.findMany).toHaveBeenCalledWith({
      orderBy: { createdAt: 'desc' },
    });
    expect(db.stream.findMany).toHaveBeenCalledWith({
      include: { user: true },
    });
  });

  it('rejects loop stream when target stream is missing', async () => {
    db.stream.findUnique.mockResolvedValue(null);

    await expect(
      service.startLoopStream('video-1', 'stream-1'),
    ).rejects.toThrow('Stream not found');
  });

  it('rejects loop stream when category is missing', async () => {
    db.stream.findUnique.mockResolvedValue(
      createMockStream({ id: 'stream-1', streamKey: 'stream-key' }),
    );
    db.streamCategory.findUnique.mockResolvedValue(null);

    await expect(
      service.startLoopStream('video-1', 'stream-1', 'category-1'),
    ).rejects.toThrow('Category not found');
    expect(db.debugVideo.findUnique).not.toHaveBeenCalled();
  });

  it('rejects loop stream when video is missing', async () => {
    db.stream.findUnique.mockResolvedValue(
      createMockStream({ id: 'stream-1', streamKey: 'stream-key' }),
    );
    db.debugVideo.findUnique.mockResolvedValue(null);

    await expect(
      service.startLoopStream('video-1', 'stream-1'),
    ).rejects.toThrow('Video not found');
  });

  it('stops active process gracefully and kills it after timeout', () => {
    jest.useFakeTimers();
    const process = {
      stdin: { write: jest.fn() },
      exitCode: null,
      signalCode: null,
      kill: jest.fn(),
    };
    const activeProcesses = (
      service as unknown as { activeProcesses: Map<string, typeof process> }
    ).activeProcesses;
    activeProcesses.set('stream-1', process);

    service.stopStream('stream-1');
    expect(process.stdin.write).toHaveBeenCalledWith('q\n');
    expect(process.kill).not.toHaveBeenCalled();

    jest.advanceTimersByTime(1_000);
    expect(process.kill).toHaveBeenCalledWith('SIGTERM');
  });
});
