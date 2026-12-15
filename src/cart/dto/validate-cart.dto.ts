import { Transform } from 'class-transformer';
import { IsOptional, IsString } from 'class-validator';

/** Dữ liệu đầu vào khi kiểm tra hợp lệ giỏ hàng trước lúc đặt hàng (có thể kèm mã giảm giá). */
export class ValidateCartDto {
  /** Mã giảm giá (coupon) muốn thử áp dụng khi kiểm tra giỏ hàng. */
  @IsOptional()
  @IsString()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  maCode?: string;
}
