import { Test, TestingModule } from '@nestjs/testing';
import { ViewerService } from './viewer.service';

describe('ViewerService', () => {
  let service: ViewerService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ViewerService],
    }).compile();

    service = module.get<ViewerService>(ViewerService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should count viewers after heartbeat', () => {
    expect(service.getViewerCount('stream-1')).toBe(0);

    service.heartbeat('stream-1', 'session-1', 'socket-1');

    expect(service.getViewerCount('stream-1')).toBe(1);
  });

  it('should refresh existing viewer heartbeat', () => {
    service.heartbeat('stream-1', 'session-1', 'socket-1');
    service.heartbeat('stream-1', 'session-1', 'socket-1');

    expect(service.getViewerCount('stream-1')).toBe(1);
  });

  it('should remove viewer immediately on disconnect', () => {
    service.heartbeat('stream-1', 'session-1', 'socket-1');

    service.disconnect('stream-1', 'session-1', 'socket-1');

    expect(service.getViewerCount('stream-1')).toBe(0);
  });

  it('should count shared session once across sockets', () => {
    service.heartbeat('stream-1', 'session-1', 'socket-1');
    service.heartbeat('stream-1', 'session-1', 'socket-2');

    service.disconnect('stream-1', 'session-1', 'socket-1');

    expect(service.getViewerCount('stream-1')).toBe(1);
  });
});
