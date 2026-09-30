import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { AdminGuard } from './admin.guard';
import { AdminUsersService } from './admin-users.service';
import { AdminSimulationService } from './admin-simulation.service';
import { StreamsModule } from '../streams/streams.module';
import { AdminStreamingService } from './admin-streaming.service';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [UsersModule, StreamsModule, StorageModule],
  providers: [
    AdminGuard,
    AdminUsersService,
    AdminSimulationService,
    AdminStreamingService,
  ],
  exports: [AdminGuard],
})
export class AdminModule {}
