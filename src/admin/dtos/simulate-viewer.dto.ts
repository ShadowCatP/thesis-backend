import { IsInt, Max, Min } from 'class-validator';

export class SimulateViewerDto {
  @IsInt()
  @Min(1)
  @Max(1000)
  count!: number;
}
