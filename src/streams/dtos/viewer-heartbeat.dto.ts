import { IsString } from 'class-validator';

export class ViewerHeartbeatDto {
  @IsString()
  streamId!: string;

  @IsString()
  sessionId!: string;
}
