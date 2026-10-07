import { Module } from '@nestjs/common';
import { ClipsService } from './clips.service';

@Module({
  providers: [ClipsService],
})
export class ClipsModule {}
