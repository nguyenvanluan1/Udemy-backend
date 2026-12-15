import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export const PAYMENT_STATUSES = [
  'ChoXuLy',
  'ThanhCong',
  'ThatBai',
  'DaHuy',
  'DaHoanTien',
  'HoanTienMotPhan',
] as const;

export const PAYMENT_GATEWAYS = ['VNPAY', 'MOMO'] as const;

/** Query lọc và phân trang danh sách giao dịch thanh toán (FR-33). */
export class QueryPaymentDto extends PaginationQueryDto {
  /** Lọc theo trạng thái giao dịch (ChoXuLy, ThanhCong, ThatBai, ...). */
  @IsOptional()
  @IsIn(PAYMENT_STATUSES)
  trangThai?: (typeof PAYMENT_STATUSES)[number];

  /** Lọc theo cổng thanh toán (VNPAY | MOMO). */
  @IsOptional()
  @IsIn(PAYMENT_GATEWAYS)
  congThanhToan?: (typeof PAYMENT_GATEWAYS)[number];

  /** Tìm kiếm gần đúng theo mã giao dịch (maGiaoDich). */
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  search?: string;
}
