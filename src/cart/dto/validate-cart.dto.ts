import { Transform } from 'class-transformer';
import { IsOptional, IsString } from 'class-validator';

export class ValidateCartDto {
  @IsOptional()
  @IsString()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  maCode?: string;
}
