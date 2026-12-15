import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

/** Query lọc thống kê thu nhập của Giảng viên (GET /instructor/earnings). */
export class QueryEarningsDto extends PaginationQueryDto {
  /** Ngày bắt đầu thống kê (ISO). */
  @IsOptional()
  @IsDateString()
  tuNgay?: string;

  /** Ngày kết thúc thống kê (ISO). */
  @IsOptional()
  @IsDateString()
  denNgay?: string;

  /** Gom nhóm biểu đồ doanh thu theo ngày, tháng (mặc định) hoặc năm. */
  @IsOptional()
  @IsIn(['day', 'month', 'year'])
  groupBy?: 'day' | 'month' | 'year' = 'month';

  /** Lọc riêng theo một khóa học cụ thể của giảng viên. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maKhoaHoc?: number;

  /** Lọc theo trạng thái thu nhập: DaGhiNhan hoặc DaDieuChinh (đã hoàn tiền). */
  @IsOptional()
  @IsIn(['DaGhiNhan', 'DaDieuChinh'])
  trangThai?: 'DaGhiNhan' | 'DaDieuChinh';

  /** Tùy chọn dành cho Admin khi muốn xem hộ thu nhập của một giảng viên cụ thể. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maGiangVien?: number;
}
