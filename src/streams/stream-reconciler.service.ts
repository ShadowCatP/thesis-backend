import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { DbService } from '../db/db.service';
import { Cron, CronExpression } from '@nestjs/schedule';

interface MediaMtxPathsListResponse {
  items: { name: string; ready: boolean }[];
}

const MEDIAMTX_API_URL = process.env.MEDIAMTX_API_URL;

@Injectable()
export class StreamReconcilerService implements OnModuleInit {
  private readonly logger = new Logger(StreamReconcilerService.name);

  constructor(private db: DbService) {}

  onModuleInit() {
    void this.reconcile();
  }

  @Cron(CronExpression.EVERY_10_SECONDS)
  async reconcile() {
    let liveIds: string[];

    try {
      const res = await fetch(`${MEDIAMTX_API_URL}/v3/paths/list`);
      if (!res.ok) {
        throw new Error(`Mediamtx api responded with ${res.status}`);
      }

      const data = (await res.json()) as MediaMtxPathsListResponse;
      liveIds = data.items
        .filter((item) => item.ready)
        .map((item) => item.name);
    } catch (err) {
      this.logger.warn(`Stream reconciliation failed ${err}`);
      return;
    }

    await this.db.stream.updateMany({
      where: { id: { in: liveIds }, isLive: false },
      data: { isLive: true },
    });

    await this.db.stream.updateMany({
      where: { id: { notIn: liveIds }, isLive: true },
      data: { isLive: false },
    });
  }
}
