import { IsOptional, IsString, MaxLength, Matches } from 'class-validator';

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(100, { message: 'Họ tên tối đa 100 ký tự' })
  @Matches(/\p{L}/u, {
    message: 'Họ tên phải chứa ít nhất một chữ cái',
  })
  hoTen?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500, {
    message: 'Ảnh đại diện tối đa 500 ký tự',
  })
  anhDaiDien?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000, {
    message: 'Giới thiệu tối đa 1000 ký tự',
  })
  gioiThieu?: string;
}
