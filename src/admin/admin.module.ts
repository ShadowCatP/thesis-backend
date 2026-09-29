import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { AdminGuard } from './admin.guard';

@Module({
  imports: [UsersModule],
  providers: [AdminGuard],
  exports: [AdminGuard],
})
export class AdminModule {}
