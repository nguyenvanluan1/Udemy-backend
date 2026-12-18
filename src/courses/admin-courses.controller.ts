import { Controller, Get, UseGuards } from '@nestjs/common';

import { CoursesService } from './courses.service';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@Controller('admin/courses')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('Admin')
export class AdminCoursesController {
  constructor(private readonly coursesService: CoursesService) {}

  // Admin chỉ được xem danh sách khóa học
  @Get()
  findAll() {
    return this.coursesService.findAllForAdmin(1, 100);
  }
}
