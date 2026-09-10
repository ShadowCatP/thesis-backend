import { IsString, MaxLength, MinLength } from 'class-validator';

export class SendMessageDto {
  @IsString()
  streamId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  content!: string;
}
