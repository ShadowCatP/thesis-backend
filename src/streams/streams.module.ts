import { Module } from '@nestjs/common';
import { StreamsService } from './streams.service';
import { StreamsController } from './streams.controller';
import { ConfigModule } from '@nestjs/config';
import { StreamReconcilerService } from './stream-reconciler.service';

@Module({
  imports: [ConfigModule],
  providers: [StreamsService, StreamReconcilerService],
  controllers: [StreamsController],
})
export class StreamsModule {}
