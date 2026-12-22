import { Type } from 'class-transformer';
import { IsOptional, IsString, MaxLength, IsInt, Min } from 'class-validator';
import { PaginationDto } from '../../users/dto/pagination.dto';

export class CourseQueryDto extends PaginationDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  keyword?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maDanhMuc?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  trinhDo?: string;
}
