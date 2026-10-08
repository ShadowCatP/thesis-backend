import { IsOptional, IsString, Max } from 'class-validator';

export class BanStreamDto {
  @IsOptional()
  @IsString()
  @Max(500)
  reason?: string;
}
