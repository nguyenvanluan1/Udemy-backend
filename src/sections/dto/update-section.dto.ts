import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateSectionDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  tenChuong?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  thuTu?: number;
}
