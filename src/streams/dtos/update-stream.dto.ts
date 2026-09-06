import { IsString } from 'class-validator';

export class HookStreamUpdateDto {
  @IsString()
  path!: string;
}
