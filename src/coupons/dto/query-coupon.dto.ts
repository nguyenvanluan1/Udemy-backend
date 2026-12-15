import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

/** Query lọc và phân trang danh sách mã giảm giá cho Admin. */
export class QueryCouponDto extends PaginationQueryDto {
  /** Tìm kiếm gần đúng theo maCode. */
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  search?: string;

  /** Lọc theo trạng thái đang hoạt động (true/false). */
  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return undefined;
  })
  @IsBoolean()
  dangHoatDong?: boolean;
}
