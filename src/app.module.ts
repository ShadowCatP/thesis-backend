import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { UsersService } from './users/users.service';
import { UsersModule } from './users/users.module';
import { DbModule } from './db/db.module';
import { ChatModule } from './chat/chat.module';
import { StreamsModule } from './streams/streams.module';
import { ScheduleModule } from '@nestjs/schedule';
import { StorageModule } from './storage/storage.module';

@Module({
  imports: [
    AuthModule,
    UsersModule,
    DbModule,
    ChatModule,
    StreamsModule,
    ScheduleModule.forRoot(),
    StorageModule,
  ],
  controllers: [AppController],
  providers: [AppService, UsersService],
})
export class AppModule {}
