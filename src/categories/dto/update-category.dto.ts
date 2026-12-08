import { IsOptional, IsString, MaxLength, Matches } from 'class-validator';

export class UpdateCategoryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100, { message: 'Tên danh mục tối đa 100 ký tự' })
  tenDanhMuc?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150, { message: 'Đường dẫn tối đa 150 ký tự' })
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Đường dẫn chỉ chứa chữ thường, số và dấu gạch ngang',
  })
  duongDan?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Mô tả tối đa 500 ký tự' })
  moTa?: string;
}
