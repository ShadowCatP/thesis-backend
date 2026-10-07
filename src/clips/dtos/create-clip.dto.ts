import { IsInt, IsString, MaxLength, Min } from 'class-validator';

export class CreateClipDto {
  @IsString() @MaxLength(100) title!: string;
  @IsInt() @Min(0) startOffsetSec!: number;
  @IsInt() @Min(0) endOffsetSec!: number;
}
