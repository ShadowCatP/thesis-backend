import { Transform } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';
import { USER_COLORS } from '../../common/constants';

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @Transform(({ value }: { value: string }) => value.trim())
  @Matches(/^[a-zA-Z0-9_]+$/, {
    message: 'Username can only contain letters, numbers and underscores',
  })
  username?: string;

  @IsOptional()
  @IsString()
  avatarUrl?: string;

  @IsOptional()
  @IsIn(USER_COLORS)
  color?: string;
}
