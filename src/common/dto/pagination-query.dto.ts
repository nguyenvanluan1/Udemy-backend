import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

/** DTO dùng chung cho các API có phân trang (NFR-02). */
export class PaginationQueryDto {
  /** Trang hiện tại (bắt đầu từ 1). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  /** Số bản ghi mỗi trang (tối đa 100 để bảo vệ hiệu năng truy vấn). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 10;
}

/** Tính toán page, limit và offset chuẩn hóa từ query phân trang. */
export function getPagination(query?: { page?: number; limit?: number }) {
  const page = Math.max(1, Number(query?.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query?.limit) || 10));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}
