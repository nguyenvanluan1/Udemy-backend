import { IsNumber, Min } from 'class-validator';

export class UpdateProgressDto {
  @IsNumber()
  @Min(0)
  currentTime: number;

  @IsNumber()
  @Min(0.1)
  duration: number;
}
