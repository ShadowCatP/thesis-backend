import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { AdminGuard } from './admin.guard';
import { AdminUsersService } from './admin-users.service';
import { AdminSimulationService } from './admin-simulation.service';
import { StreamsModule } from '../streams/streams.module';
import { AdminStreamingService } from './admin-streaming.service';
import { StorageModule } from '../storage/storage.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [UsersModule, StreamsModule, StorageModule],
  providers: [
    AdminGuard,
    AdminUsersService,
    AdminSimulationService,
    AdminStreamingService,
    AdminService,
  ],
  exports: [AdminGuard],
  controllers: [AdminController],
})
export class AdminModule {}
