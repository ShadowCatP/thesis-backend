import { forwardRef, Module } from '@nestjs/common';
import { FollowsService } from './follows.service';
import { StreamsModule } from '../streams/streams.module';

@Module({
  imports: [forwardRef(() => StreamsModule)],
  providers: [FollowsService],
  exports: [FollowsService],
})
export class FollowsModule {}
