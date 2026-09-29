import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { AdminGuard } from './admin.guard';
import { AdminUsersService } from './admin-users.service';
import { AdminSimulationService } from './admin-simulation.service';

@Module({
  imports: [UsersModule],
  providers: [AdminGuard, AdminUsersService, AdminSimulationService],
  exports: [AdminGuard],
})
export class AdminModule {}
