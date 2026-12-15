import {
  IsString,
  IsNotEmpty,
  IsInt,
  IsOptional,
  IsNumber,
  Min,
  MaxLength,
} from 'class-validator';

import { Type } from 'class-transformer';

export class UpdateCourseDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  tenKhoaHoc?: string;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  maDanhMuc?: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  duongDan?: string;

  @IsOptional()
  @IsString()
  moTaNgan?: string;

  @IsOptional()
  @IsString()
  moTaChiTiet?: string;

  @IsOptional()
  @IsString()
  anhBia?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  giaGoc?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  giaKhuyenMai?: number;

  @IsOptional()
  @IsString()
  trinhDo?: string;
}
