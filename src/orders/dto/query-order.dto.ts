import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export const ORDER_STATUSES = [
  'ChoThanhToan',
  'DaThanhToan',
  'DaHuy',
  'HetHan',
  'HoanTienMotPhan',
  'DaHoanTien',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Query lọc và phân trang danh sách đơn hàng cho Học viên & Admin. */
export class QueryOrderDto extends PaginationQueryDto {
  /** Lọc theo trạng thái đơn hàng. */
  @IsOptional()
  @IsIn(ORDER_STATUSES)
  trangThai?: OrderStatus;

  /** Tìm kiếm theo mã đơn hàng (maDonHangCode). */
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  search?: string;
}
