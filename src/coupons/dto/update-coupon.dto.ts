import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

/** Dữ liệu đầu vào khi Admin cập nhật mã giảm giá (PATCH /admin/coupons/:id). */
export class UpdateCouponDto {
  @IsOptional()
  @IsString()
  @MaxLength(50)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  maCode?: string;

  @IsOptional()
  @IsIn(['PhanTram', 'TienMat'])
  loaiGiamGia?: 'PhanTram' | 'TienMat';

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  giaTriGiam?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  giamToiDa?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  donHangToiThieu?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  soLuongSuDung?: number | null;

  @IsOptional()
  @IsDateString()
  ngayBatDau?: string;

  @IsOptional()
  @IsDateString()
  ngayKetThuc?: string;

  @IsOptional()
  @IsBoolean()
  dangHoatDong?: boolean;
}
