import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

/** Dữ liệu đầu vào để khởi tạo URL thanh toán VNPay (POST /payments/vnpay/create). */
export class CreateVnpayPaymentDto {
  /** ID số của đơn hàng cần thanh toán (có thể truyền maDonHang hoặc maDonHangCode). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maDonHang?: number;

  /** Mã code đơn hàng (ví dụ EDU20261211...). */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  maDonHangCode?: string;

  /** Mã ngân hàng chọn sẵn trên VNPay (tùy chọn, ví dụ NCB, VNPAYQR). */
  @IsOptional()
  @IsString()
  @MaxLength(20)
  bankCode?: string;

  /** Ngôn ngữ hiển thị cổng thanh toán VNPay: vn hoặc en. */
  @IsOptional()
  @IsIn(['vn', 'en'])
  locale?: 'vn' | 'en';
}

/** Dữ liệu dùng để giả lập callback IPN trên localhost khi bật ENABLE_VNPAY_MOCK=true. */
export class MockVnpayIpnDto {
  /** Mã giao dịch VNPay (vnp_TxnRef) đã tạo ở bước vnpay/create. */
  @IsString()
  @MaxLength(100)
  maGiaoDich: string;

  /** true = mô phỏng thanh toán thành công (00), false = mô phỏng khách hủy (24). */
  @IsOptional()
  success?: boolean = true;
}
