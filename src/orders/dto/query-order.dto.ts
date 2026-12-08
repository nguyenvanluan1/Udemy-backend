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

export class QueryOrderDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(ORDER_STATUSES)
  trangThai?: OrderStatus;

  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  search?: string;
}
