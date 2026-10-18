import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';

const HEARTBEAT_WINDOW_MS = 60_000; // if no heartbeat detected in the window => viewer is not longer counted
const HEARTBEAT_INTERVAL_MS = 15_000;

@Injectable()
export class ViewerService implements OnModuleDestroy {
  // streamId -> (sessionId -> (socketId -> lastSeenAt))
  heartbeats = new Map<string, Map<string, Map<string, number>>>();

  heartbeat(streamId: string, sessionId: string, socketId: string) {
    let sessions = this.heartbeats.get(streamId);
    if (!sessions) {
      sessions = new Map();
      this.heartbeats.set(streamId, sessions);
    }

    let sockets = sessions.get(sessionId);
    if (!sockets) {
      sockets = new Map();
      sessions.set(sessionId, sockets);
    }
    sockets.set(socketId, Date.now());
  }

  disconnect(streamId: string, sessionId: string, socketId: string) {
    const sessions = this.heartbeats.get(streamId);
    if (!sessions) return;

    const sockets = sessions.get(sessionId);
    if (!sockets) return;

    sockets.delete(socketId);
    if (sockets.size > 0) return;

    sessions.delete(sessionId);
    if (sessions.size === 0) this.heartbeats.delete(streamId);
  }

  getViewerCount(streamId: string) {
    const sessions = this.heartbeats.get(streamId);
    if (!sessions) return 0;

    const cutoff = Date.now() - HEARTBEAT_WINDOW_MS;
    let count = 0;
    for (const sockets of sessions.values()) {
      if ([...sockets.values()].some((lastSeen) => lastSeen >= cutoff)) {
        count++;
      }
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
      for (const [sessionId, sockets] of sessions) {
        for (const [socketId, lastSeen] of sockets) {
          if (lastSeen < cutoff) sockets.delete(socketId);
        }
        if (sockets.size === 0) sessions.delete(sessionId);
      }
      if (sessions.size === 0) this.heartbeats.delete(streamId);
    }
  }
  onModuleDestroy() {
    this.heartbeats.clear();
  }
}
