import { IsString } from 'class-validator';

export class JoinRoomDto {
  @IsString()
  streamId!: string;
}
