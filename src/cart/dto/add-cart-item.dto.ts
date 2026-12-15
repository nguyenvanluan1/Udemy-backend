import { IsInt, Min } from 'class-validator';

/** Dữ liệu đầu vào khi học viên thêm một khóa học vào giỏ hàng (POST /cart/items). */
export class AddCartItemDto {
  /** ID khóa học muốn thêm vào giỏ. */
  @IsInt()
  @Min(1)
  maKhoaHoc: number;
}
