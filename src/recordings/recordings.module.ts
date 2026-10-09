import { Module } from '@nestjs/common';
import { RecordingsService } from './recordings.service';
import { RecordingsController } from './recordings.controller';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [StorageModule],
  providers: [RecordingsService],
  exports: [RecordingsService],
  controllers: [RecordingsController],
})
export class RecordingsModule {}
