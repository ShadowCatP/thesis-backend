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
import { ConfigModule } from '@nestjs/config';
import { FollowsModule } from './follows/follows.module';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { CategoriesModule } from './categories/categories.module';
import { AdminModule } from './admin/admin.module';
import { RecordingsModule } from './recordings/recordings.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    EventEmitterModule.forRoot(),
    AuthModule,
    UsersModule,
    DbModule,
    ChatModule,
    StreamsModule,
    ...(process.env.NODE_ENV === 'test' ? [] : [ScheduleModule.forRoot()]),
    StorageModule,
    FollowsModule,
    CategoriesModule,
    AdminModule,
    RecordingsModule,
  ],
  controllers: [AppController],
  providers: [AppService, UsersService],
})
export class AppModule {}
