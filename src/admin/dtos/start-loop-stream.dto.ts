import { IsString } from 'class-validator';

export class StartLoopStreamDto {
  @IsString()
  targetStreamId!: string;
}
