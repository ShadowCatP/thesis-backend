import { forwardRef, Module } from '@nestjs/common';
import { StreamsService } from './streams.service';
import { StreamsController } from './streams.controller';
import { StreamReconcilerService } from './stream-reconciler.service';
import { FollowsModule } from '../follows/follows.module';
import { ViewerService } from './viewer.service';
import { StreamsGateway } from './streams.gateway';
import { ThumbnailService } from './thumbnail.service';
import { StorageModule } from '../storage/storage.module';
import { ModerationService } from './moderation.service';

@Module({
  imports: [forwardRef(() => FollowsModule), StorageModule],
  providers: [
    StreamsService,
    StreamReconcilerService,
    ViewerService,
    StreamsGateway,
    ThumbnailService,
    ModerationService,
  ],
  controllers: [StreamsController],
  exports: [ViewerService, ModerationService, StreamsService],
})
export class StreamsModule {}
