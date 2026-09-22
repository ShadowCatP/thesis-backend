import { Module } from '@nestjs/common';
import { StreamsService } from './streams.service';
import { StreamsController } from './streams.controller';
import { StreamReconcilerService } from './stream-reconciler.service';
import { FollowsModule } from '../follows/follows.module';

@Module({
  imports: [FollowsModule],
  providers: [StreamsService, StreamReconcilerService],
  controllers: [StreamsController],
})
export class StreamsModule {}
