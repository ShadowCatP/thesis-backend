import { IsInt, Max, Min } from 'class-validator';

export class CreateTestUsersDto {
  @IsInt()
  @Min(1)
  @Max(100)
  count!: number;
}
