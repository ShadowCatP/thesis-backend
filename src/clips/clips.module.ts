import { Module } from '@nestjs/common';
import { ClipsService } from './clips.service';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [StorageModule],
  providers: [ClipsService],
})
export class ClipsModule {}
