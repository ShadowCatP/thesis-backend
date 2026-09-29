import { Module } from '@nestjs/common';
import { ChatGateway } from './chat.gateway';
import { JwtModule } from '@nestjs/jwt';
import { StreamsModule } from '../streams/streams.module';

@Module({
  imports: [JwtModule.register({}), StreamsModule],
  providers: [ChatGateway],
})
export class ChatModule {}
