import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class QueryEarningsDto extends PaginationQueryDto {
  @IsOptional()
  @IsDateString()
  tuNgay?: string;

  @IsOptional()
  @IsDateString()
  denNgay?: string;

  @IsOptional()
  @IsIn(['day', 'month', 'year'])
  groupBy?: 'day' | 'month' | 'year' = 'month';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maKhoaHoc?: number;

  @IsOptional()
  @IsIn(['DaGhiNhan', 'DaDieuChinh'])
  trangThai?: 'DaGhiNhan' | 'DaDieuChinh';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maGiangVien?: number;
}
