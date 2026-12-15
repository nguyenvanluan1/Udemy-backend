import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsNumber, IsOptional, Max, Min } from 'class-validator';

/** Query lọc báo cáo doanh thu & giao dịch cho Admin (FR-39). */
export class QueryRevenueReportDto {
  /** Ngày bắt đầu lọc (ISO). */
  @IsOptional()
  @IsDateString()
  tuNgay?: string;

  /** Ngày kết thúc lọc (ISO). */
  @IsOptional()
  @IsDateString()
  denNgay?: string;

  /** Nhóm biểu đồ theo ngày, tháng (mặc định) hoặc năm. */
  @IsOptional()
  @IsIn(['day', 'month', 'year'])
  groupBy?: 'day' | 'month' | 'year' = 'month';
}

/** Dữ liệu đầu vào khi Admin cập nhật tỷ lệ hoa hồng nền tảng (PATCH /admin/settings/commission). */
export class UpdateCommissionDto {
  /** Tỷ lệ phần trăm hoa hồng nền tảng thu (0 - 100%). */
  @Type(() => Number)
  @IsNumber()
  @Min(0, { message: 'Tỷ lệ hoa hồng không được nhỏ hơn 0%' })
  @Max(100, { message: 'Tỷ lệ hoa hồng không được lớn hơn 100%' })
  tyLeHoaHong: number;
}
