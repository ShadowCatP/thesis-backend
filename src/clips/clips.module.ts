import { Module } from '@nestjs/common';
import { ClipsService } from './clips.service';
import { StorageModule } from '../storage/storage.module';
import { ClipsController } from './clips.controller';

@Module({
  imports: [StorageModule],
  providers: [ClipsService],
  controllers: [ClipsController],
})
export class ClipsModule {}
