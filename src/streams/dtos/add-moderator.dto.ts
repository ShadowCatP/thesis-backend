import { IsString } from 'class-validator';

export class AddModeratorDto {
  @IsString()
  username!: string;
}
