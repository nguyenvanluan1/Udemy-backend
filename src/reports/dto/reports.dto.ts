import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsNumber, IsOptional, Max, Min } from 'class-validator';

export class QueryRevenueReportDto {
  @IsOptional()
  @IsDateString()
  tuNgay?: string;

  @IsOptional()
  @IsDateString()
  denNgay?: string;

  @IsOptional()
  @IsIn(['day', 'month', 'year'])
  groupBy?: 'day' | 'month' | 'year' = 'month';
}

export class UpdateCommissionDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0, { message: 'Tỷ lệ hoa hồng không được nhỏ hơn 0%' })
  @Max(100, { message: 'Tỷ lệ hoa hồng không được lớn hơn 100%' })
  tyLeHoaHong: number;
}
