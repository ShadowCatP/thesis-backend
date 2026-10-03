import { IsOptional, IsString } from 'class-validator';

export class StartLoopStreamDto {
  @IsString()
  targetStreamId!: string;

  @IsOptional()
  @IsString()
  categoryId?: string;
}
