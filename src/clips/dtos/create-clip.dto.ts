import { IsInt, IsString, Max, MaxLength, Min } from 'class-validator';

export class CreateClipDto {
  @IsString() @MaxLength(100) title!: string;
  @IsInt() @Min(0) @Max(60) durationSec!: number;
}
