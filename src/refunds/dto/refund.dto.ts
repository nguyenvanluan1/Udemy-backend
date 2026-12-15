import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

/** Dữ liệu đầu vào khi học viên gửi yêu cầu hoàn tiền cho đơn hàng đã thanh toán (POST /refunds). */
export class CreateRefundDto {
  /** ID đơn hàng cần hoàn tiền. */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maDonHang: number;

  /** Lý do yêu cầu hoàn tiền (bắt buộc). */
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng cung cấp lý do hoàn tiền' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  lyDo: string;
}

/** Dữ liệu đầu vào khi Admin duyệt hoặc từ chối yêu cầu hoàn tiền (PATCH /admin/refunds/:id). */
export class ProcessRefundDto {
  /** Hành động xử lý: CHAP_NHAN hoặc TU_CHOI (hỗ trợ song song với trường trangThai). */
  @IsOptional()
  @IsIn(['CHAP_NHAN', 'TU_CHOI'])
  hanhDong?: 'CHAP_NHAN' | 'TU_CHOI';

  /** Hoặc truyền trực tiếp trạng thái mới: DaChapNhan | TuChoi | ThanhCong. */
  @IsOptional()
  @IsIn(['DaChapNhan', 'TuChoi', 'ThanhCong'])
  trangThai?: 'DaChapNhan' | 'TuChoi' | 'ThanhCong';

  /** Ghi chú của quản trị viên (bắt buộc nhập khi từ chối hoàn tiền theo FR-35). */
  @IsOptional()
  @IsString()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  ghiChuQuanTri?: string;

  /** Số tiền hoàn thực tế (tùy chọn; mặc định hoàn 100% tongThanhToan của đơn hàng). */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  soTienHoan?: number;
}

export const REFUND_STATUSES = [
  'ChoDuyet',
  'DaChapNhan',
  'TuChoi',
  'DangXuLy',
  'ThanhCong',
  'ThatBai',
] as const;

/** Query lọc và phân trang danh sách yêu cầu hoàn tiền. */
export class QueryRefundDto extends PaginationQueryDto {
  /** Lọc theo trạng thái yêu cầu hoàn tiền. */
  @IsOptional()
  @IsIn(REFUND_STATUSES)
  trangThai?: (typeof REFUND_STATUSES)[number];
}
