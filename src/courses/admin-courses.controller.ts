import {
  Controller,
  Patch,
  Param,
  Body,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';

import { CoursesService } from './courses.service';
import { RejectCourseDto } from './dto/reject-course.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@Controller('admin/courses')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('Admin')
export class AdminCoursesController {
  constructor(private readonly coursesService: CoursesService) {}

  @Patch(':id/approve')
  approve(@Param('id', ParseIntPipe) id: number) {
    return this.coursesService.approve(id);
  }

  @Patch(':id/reject')
  reject(@Param('id', ParseIntPipe) id: number, @Body() dto: RejectCourseDto) {
    return this.coursesService.reject(id, dto.lyDoTuChoi);
  }
}
