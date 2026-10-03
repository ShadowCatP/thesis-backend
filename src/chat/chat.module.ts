import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { StreamsModule } from '../streams/streams.module';
import { UsersModule } from '../users/users.module';
import { ChatGateway } from './chat.gateway';

@Module({
  imports: [JwtModule.register({}), StreamsModule, UsersModule],
  providers: [ChatGateway],
})
export class ChatModule {}
