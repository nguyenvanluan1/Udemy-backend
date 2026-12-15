import { IsInt, IsNotEmpty, IsString, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateSectionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  tenChuong: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  thuTu: number;
}
