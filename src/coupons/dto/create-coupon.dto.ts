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

/** Dữ liệu đầu vào khi Admin tạo mới mã giảm giá (POST /admin/coupons). */
export class CreateCouponDto {
  /** Mã coupon (tự động chuẩn hóa in hoa và bỏ khoảng trắng). */
  @IsString()
  @IsNotEmpty({ message: 'Mã giảm giá không được để trống' })
  @MaxLength(50)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  maCode: string;

  /** Hình thức giảm: PhanTram (%) hoặc TienMat (VNĐ). */
  @IsIn(['PhanTram', 'TienMat'], {
    message: 'Loại giảm giá phải là PhanTram hoặc TienMat',
  })
  loaiGiamGia: 'PhanTram' | 'TienMat';

  /** Giá trị giảm (> 0; nếu là PhanTram thì tối đa 100). */
  @Type(() => Number)
  @IsNumber()
  @Min(0.01, { message: 'Giá trị giảm phải lớn hơn 0' })
  giaTriGiam: number;

  /** Số tiền giảm tối đa khi áp dụng giảm theo phần trăm (tùy chọn). */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  giamToiDa?: number | null;

  /** Giá trị đơn hàng tối thiểu để được áp dụng mã (mặc định 0). */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  donHangToiThieu?: number;

  /** Tổng số lượt sử dụng tối đa của mã (null = không giới hạn). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  soLuongSuDung?: number | null;

  /** Thời điểm bắt đầu có hiệu lực (chuỗi ISO). */
  @IsDateString({}, { message: 'Ngày bắt đầu phải là định dạng ISO hợp lệ' })
  ngayBatDau: string;

  /** Thời điểm hết hạn (chuỗi ISO, phải lớn hơn ngayBatDau). */
  @IsDateString({}, { message: 'Ngày kết thúc phải là định dạng ISO hợp lệ' })
  ngayKetThuc: string;

  /** Trạng thái bật/tắt mã giảm giá (mặc định true). */
  @IsOptional()
  @IsBoolean()
  dangHoatDong?: boolean;
}
