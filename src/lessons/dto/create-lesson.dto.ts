import {
  IsString,
  IsNotEmpty,
  IsEnum,
  IsOptional,
  IsInt,
  IsBoolean,
  Min,
  MaxLength,
} from 'class-validator';

import { Type } from 'class-transformer';

enum LoaiBaiHoc {
  Video = 'Video',
  TaiLieu = 'TaiLieu',
  VanBan = 'VanBan',
}

export class CreateLessonDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  tenBaiHoc: string;

  @IsEnum(LoaiBaiHoc)
  loaiBaiHoc: LoaiBaiHoc;

  @IsOptional()
  @IsString()
  duongDanNoiDung?: string;

  @IsOptional()
  @IsString()
  noiDungVanBan?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  thoiLuongGiay?: number;

  @IsOptional()
  @IsBoolean()
  laBaiHocXemThu?: boolean;

  @IsOptional()
  @IsBoolean()
  batBuocHoanThanh?: boolean;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  thuTu: number;
}
