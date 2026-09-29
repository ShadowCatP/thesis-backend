import { IsString } from 'class-validator';

export class DeleteMessageDto {
  @IsString()
  streamId!: string;

  @IsString()
  messageId!: string;
}
