import {
  IsArray,
  IsInt,
  ArrayNotEmpty,
  ArrayUnique,
  Min,
} from 'class-validator';

export class ReorderLessonsDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  lessonIds: number[];
}
