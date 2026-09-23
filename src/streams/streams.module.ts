import { forwardRef, Module } from '@nestjs/common';
import { StreamsService } from './streams.service';
import { StreamsController } from './streams.controller';
import { StreamReconcilerService } from './stream-reconciler.service';
import { FollowsModule } from '../follows/follows.module';
import { ViewerService } from './viewer.service';

@Module({
  imports: [forwardRef(() => FollowsModule)],
  providers: [StreamsService, StreamReconcilerService, ViewerService],
  controllers: [StreamsController],
  exports: [ViewerService],
})
export class StreamsModule {}
