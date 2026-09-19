import { Module } from '@nestjs/common';
import { StreamsService } from './streams.service';
import { StreamsController } from './streams.controller';
import { StreamReconcilerService } from './stream-reconciler.service';

@Module({
  providers: [StreamsService, StreamReconcilerService],
  controllers: [StreamsController],
})
export class StreamsModule {}
