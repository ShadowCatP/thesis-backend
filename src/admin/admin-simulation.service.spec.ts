import { EventEmitter2 } from '@nestjs/event-emitter';
import { AdminSimulationService } from './admin-simulation.service';
import { ViewerService } from '../streams/viewer.service';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { Test, TestingModule } from '@nestjs/testing';

describe('AdminSimulationService', () => {
  let service: AdminSimulationService;
  let viewerService: DeepMockProxy<ViewerService>;
  let eventEmitter: DeepMockProxy<EventEmitter2>;

  beforeEach(async () => {
    viewerService = mockDeep<ViewerService>();
    eventEmitter = mockDeep<EventEmitter2>();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminSimulationService,
        { provide: ViewerService, useValue: viewerService },
        { provide: EventEmitter2, useValue: eventEmitter },
      ],
    }).compile();

    service = module.get<AdminSimulationService>(AdminSimulationService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('creates simulated viewers and heartbeats each session', () => {
    service.setSimulatedViewerCount('stream-1', 3);

    expect(viewerService.heartbeat).toHaveBeenCalledTimes(3);
    for (const [streamId, sessionId, heartbeatId] of viewerService.heartbeat
      .mock.calls) {
      expect(streamId).toBe('stream-1');
      expect(sessionId).toMatch(/^debug-/);
      expect(heartbeatId).toBe(sessionId);
    }
  });

  it('removes simulated viewers when count is non-positive', () => {
    service.setSimulatedViewerCount('stream-1', 1);
    viewerService.heartbeat.mockClear();

    service.setSimulatedViewerCount('stream-1', 0);
    service.setSimulatedViewerCount('stream-2', 0);

    expect(viewerService.heartbeat).not.toHaveBeenCalled();
  });

  it('emits requested number of generated chat messages', async () => {
    jest.useFakeTimers();
    const generation = service.generateChatMessages('stream-1', 2);

    await jest.runAllTimersAsync();
    await generation;

    expect(eventEmitter.emit).toHaveBeenCalledTimes(2);
    for (const [event, payload] of eventEmitter.emit.mock.calls) {
      expect(event).toBe('chat.debug-message');
      const debugPayload = payload as {
        streamId: string;
        message: {
          userId: string;
          username: string;
          color: string;
          role: string;
          content: string;
          sentAt: string;
        };
      };
      expect(debugPayload.streamId).toBe('stream-1');
      expect(debugPayload.message.userId).toMatch(/^debug-/);
      expect(debugPayload.message.username).toEqual(expect.any(String));
      expect(debugPayload.message.color).toEqual(expect.any(String));
      expect(debugPayload.message.role).toBe('viewer');
      expect(debugPayload.message.content).toEqual(expect.any(String));
      expect(debugPayload.message.sentAt).toEqual(expect.any(String));
    }
  });
});
