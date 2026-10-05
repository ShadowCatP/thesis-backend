import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class HookStreamUpdateDto {
  @IsString()
  path!: string;
}

export class UpdateStreamDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  title?: string | null;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsBoolean()
  isAgeRestricted?: boolean;
}
