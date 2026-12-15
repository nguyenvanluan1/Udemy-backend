import { Transform, Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

/** Dữ liệu đầu vào để kiểm tra và tính thử mã giảm giá (POST /coupons/validate). */
export class ValidateCouponDto {
  /** Mã coupon người dùng nhập. */
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập mã giảm giá' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  maCode: string;

  /** Danh sách ID khóa học mua ngay (nếu không truyền sẽ tự tính theo giỏ hàng hiện tại). */
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(1, { each: true })
  maKhoaHocIds?: number[];

  /** Tổng tiền dự kiến dùng để xem trước khi giỏ hàng chưa có khóa học. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  tongTien?: number;
}
