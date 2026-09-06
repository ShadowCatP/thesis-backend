import { IsString } from 'class-validator';

export class ValidateStreamKeyDto {
  @IsString()
  action!: string;

  @IsString()
  path!: string;

  @IsString()
  token!: string;
}
