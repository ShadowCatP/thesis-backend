import { Injectable } from '@nestjs/common';
import { ViewerService } from '../streams/viewer.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomUUID } from 'crypto';
import { Interval } from '@nestjs/schedule';
import { pickRandomUserColor } from '../common/constants';

const FAKE_USERNAMES = [
  'lurker42',
  'chat_enjoyer',
  'pixel_pete',
  'noisy_viewer',
  'testbot',
];
const FAKE_PHRASES = [
  'PogChamp',
  'this is great',
  'lol',
  'W stream',
  'can you do that again?',
  'first time here, loving it',
  'POG',
];

@Injectable()
export class AdminSimulationService {
  private simulatedViewers = new Map<string, string[]>();

  constructor(
    private viewerService: ViewerService,
    private eventEmitter: EventEmitter2,
  ) {}

  setSimulatedViewerCount(streamId: string, count: number) {
    if (count <= 0) {
      this.simulatedViewers.delete(streamId);
      return;
    }
    const sessionIds = Array.from(
      { length: count },
      () => `debug-${randomUUID()}`,
    );
    this.simulatedViewers.set(streamId, sessionIds);
    this.heartbeatAll();
  }

  async generateChatMessages(streamId: string, count: number) {
    for (let i = 0; i < count; i++) {
      const username =
        FAKE_USERNAMES[Math.floor(Math.random() * FAKE_USERNAMES.length)];
      const content =
        FAKE_PHRASES[Math.floor(Math.random() * FAKE_PHRASES.length)];

      this.eventEmitter.emit('chat.debug-message', {
        streamId,
        message: {
          id: randomUUID(),
          userId: `debug-${username}`,
          username,
          color: pickRandomUserColor(),
          role: 'viewer' as const,
          content,
          sentAt: new Date().toISOString(),
        },
      });

      await new Promise((resolve) =>
        setTimeout(resolve, 150 + Math.random() * 250),
      );
    }
  }

  @Interval(15_000)
  private heartbeatAll() {
    for (const [streamId, sessionIds] of this.simulatedViewers) {
      for (const sessionId of sessionIds) {
        this.viewerService.heartbeat(streamId, sessionId, sessionId);
      }
    }
  }
}
