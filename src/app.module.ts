import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { UsersService } from './users/users.service';
import { UsersModule } from './users/users.module';
import { DbModule } from './db/db.module';
import { ChatModule } from './chat/chat.module';
import { StreamsModule } from './streams/streams.module';

@Module({
  imports: [AuthModule, UsersModule, DbModule, ChatModule, StreamsModule],
  controllers: [AppController],
  providers: [AppService, UsersService],
})
export class AppModule {}
