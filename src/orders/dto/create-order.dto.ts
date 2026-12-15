import { Transform, Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

/** Dữ liệu đầu vào khi học viên đặt hàng / checkout (POST /orders). */
export class CreateOrderDto {
  /** Mã giảm giá áp dụng cho đơn hàng (tùy chọn). */
  @IsOptional()
  @IsString()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  maCode?: string;

  /**
   * Danh sách ID khóa học cần mua (tùy chọn).
   * Nếu không truyền, hệ thống tự động lấy toàn bộ khóa học đang có trong giỏ hàng của học viên.
   */
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(1, { each: true })
  maKhoaHocIds?: number[];
}
