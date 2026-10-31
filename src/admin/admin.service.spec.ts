import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AdminService } from './admin.service';
import { AdminStreamingService } from './admin-streaming.service';
import { DbService } from '../db/db.service';
import { RecordingsService } from '../recordings/recordings.service';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { Test, TestingModule } from '@nestjs/testing';
import { createMockStream } from '../common/utils/test-mocks';

describe('AdminService', () => {
  let service: AdminService;
  let db: DeepMockProxy<DbService>;
  let adminStreamingService: DeepMockProxy<AdminStreamingService>;
  let events: DeepMockProxy<EventEmitter2>;
  let config: DeepMockProxy<ConfigService>;
  let recordingsService: DeepMockProxy<RecordingsService>;

  beforeEach(async () => {
    db = mockDeep<DbService>();
    adminStreamingService = mockDeep<AdminStreamingService>();
    events = mockDeep<EventEmitter2>();
    config = mockDeep<ConfigService>();
    recordingsService = mockDeep<RecordingsService>();
    config.get.mockReturnValue('http://mediamtx:9997');
    recordingsService.removeFinal.mockResolvedValue(undefined);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminService,
        { provide: DbService, useValue: db },
        { provide: AdminStreamingService, useValue: adminStreamingService },
        { provide: EventEmitter2, useValue: events },
        { provide: ConfigService, useValue: config },
        { provide: RecordingsService, useValue: recordingsService },
      ],
    }).compile();

    service = module.get<AdminService>(AdminService);
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false } as Response);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('rejects banning a missing stream', async () => {
    db.stream.findUnique.mockResolvedValue(null);

    await expect(service.banStream('stream-1')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('rejects banning an admin-owned stream', async () => {
    db.stream.findUnique.mockResolvedValue({
      ...createMockStream({ id: 'stream-1' }),
      user: { isAdmin: true },
    } as unknown as Awaited<ReturnType<DbService['stream']['findUnique']>>);

    await expect(service.banStream('stream-1')).rejects.toThrow(
      new ForbiddenException('Cannot ban this user'),
    );
    expect(db.stream.update).not.toHaveBeenCalled();
  });

  it('returns already banned stream without repeating side effects', async () => {
    const stream = {
      ...createMockStream({ id: 'stream-1', isBanned: true }),
      user: { isAdmin: false },
    };
    db.stream.findUnique.mockResolvedValue(stream);

    await expect(service.banStream('stream-1')).resolves.toBe(stream);
    expect(db.stream.update).not.toHaveBeenCalled();
    expect(adminStreamingService.stopStream).not.toHaveBeenCalled();
  });

  it('bans stream, stops it, removes recording, and emits status update', async () => {
    const stream = {
      ...createMockStream({ id: 'stream-1', isBanned: false, isLive: true }),
      user: { isAdmin: false },
    };
    const updated = createMockStream({ id: 'stream-1', isBanned: true });
    db.stream.findUnique.mockResolvedValue(stream);
    db.stream.update.mockResolvedValue(updated);

    await expect(service.banStream('stream-1', 'spam')).resolves.toBe(updated);

    const updateCall = db.stream.update.mock.calls[0]?.[0] as {
      where: { id: string };
      data: {
        isBanned: boolean;
        banReason: string | null;
        isLive: boolean;
        bannedAt: Date;
      };
    };
    expect(updateCall.where.id).toBe('stream-1');
    expect(updateCall.data.isBanned).toBe(true);
    expect(updateCall.data.banReason).toBe('spam');
    expect(updateCall.data.isLive).toBe(false);
    expect(updateCall.data.bannedAt).toBeInstanceOf(Date);
    expect(adminStreamingService.stopStream).toHaveBeenCalledWith('stream-1');
    expect(recordingsService.removeFinal).toHaveBeenCalledWith('stream-1');
    expect(db.streamRecording.deleteMany).toHaveBeenCalledWith({
      where: { streamId: 'stream-1' },
    });
    expect(events.emit).toHaveBeenCalledWith('stream.status-changed', [
      { streamId: 'stream-1', isLive: false },
    ]);
  });

  it('rejects unbanning a missing stream', async () => {
    db.stream.findUnique.mockResolvedValue(null);

    await expect(service.unbanStream('stream-1')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('clears ban fields when unbanning a stream', async () => {
    const updated = createMockStream({ id: 'stream-1', isBanned: false });
    db.stream.findUnique.mockResolvedValue(
      createMockStream({ id: 'stream-1' }),
    );
    db.stream.update.mockResolvedValue(updated);

    await expect(service.unbanStream('stream-1')).resolves.toBe(updated);
    expect(db.stream.update).toHaveBeenCalledWith({
      where: { id: 'stream-1' },
      data: { isBanned: false, bannedAt: null, banReason: null },
    });
  });
});
