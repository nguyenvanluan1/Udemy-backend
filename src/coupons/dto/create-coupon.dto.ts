import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateCouponDto {
  @IsString()
  @IsNotEmpty({ message: 'Mã giảm giá không được để trống' })
  @MaxLength(50)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  maCode: string;

  @IsIn(['PhanTram', 'TienMat'], {
    message: 'Loại giảm giá phải là PhanTram hoặc TienMat',
  })
  loaiGiamGia: 'PhanTram' | 'TienMat';

  @Type(() => Number)
  @IsNumber()
  @Min(0.01, { message: 'Giá trị giảm phải lớn hơn 0' })
  giaTriGiam: number;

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

  @IsDateString({}, { message: 'Ngày bắt đầu phải là định dạng ISO hợp lệ' })
  ngayBatDau: string;

  @IsDateString({}, { message: 'Ngày kết thúc phải là định dạng ISO hợp lệ' })
  ngayKetThuc: string;

  @IsOptional()
  @IsBoolean()
  dangHoatDong?: boolean;
}
