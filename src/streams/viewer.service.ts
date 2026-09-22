import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';

const HEARTBEAT_WINDOW_MS = 60_000; // if no heartbeat detected in the window => viewer is not longer counted
const HEARTBEAT_INTERVAL_MS = 15_000;

@Injectable()
export class ViewerService implements OnModuleDestroy {
  // streamId -> (sessionId -> lastSeenAt)
  // ? should consider implementing it in key value storage like redis
  heartbeats = new Map<string, Map<string, number>>();

  heartbeat(streamId: string, sessionId: string) {
    let sessions = this.heartbeats.get(streamId);
    if (!sessions) {
      sessions = new Map();
      this.heartbeats.set(streamId, sessions);
    }
    sessions.set(sessionId, Date.now());
  }

  getViewerCount(streamId: string) {
    const sessions = this.heartbeats.get(streamId);
    if (!sessions) return 0;

    const cutoff = Date.now() - HEARTBEAT_WINDOW_MS;
    let count = 0;
    for (const lastSeen of sessions.values()) {
      if (lastSeen >= cutoff) count++;
    }
    return count;
  }

  getViewerCounts(streamIds: string[]) {
    return Object.fromEntries(
      streamIds.map((id) => [id, this.getViewerCount(id)]),
    );
  }

  @Interval(HEARTBEAT_INTERVAL_MS)
  private checkHeartbeats() {
    const cutoff = Date.now() - HEARTBEAT_WINDOW_MS;
    for (const [streamId, sessions] of this.heartbeats) {
      for (const [sessionId, lastSeen] of sessions) {
        if (lastSeen < cutoff) sessions.delete(sessionId);
      }
      if (sessions.size === 0) this.heartbeats.delete(streamId);
    }
  }
  onModuleDestroy() {
    this.heartbeats.clear();
  }
}
