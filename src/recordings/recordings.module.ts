import { Module } from '@nestjs/common';
import { RecordingsService } from './recordings.service';
import { RecordingsController } from './recordings.controller';

@Module({
  providers: [RecordingsService],
  exports: [RecordingsService],
  controllers: [RecordingsController],
})
export class RecordingsModule {}
