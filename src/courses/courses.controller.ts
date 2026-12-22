import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Query,
  Body,
  Request,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';

import { CoursesService } from './courses.service';
import { CreateCourseDto } from './dto/create-course.dto';
import { UpdateCourseDto } from './dto/update-course.dto';
import { CourseQueryDto } from './dto/course-query.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@Controller('courses')
export class CoursesController {
  constructor(private readonly coursesService: CoursesService) {}

  // Danh sách khóa học đã xuất bản
  @Get()
  findAll(@Query() query: CourseQueryDto) {
    const page = Number(query.page) || 1;
    const limit = Number(query.limit) || 12;

    return this.coursesService.findAll(
      page,
      limit,
      query.keyword,
      query.maDanhMuc,
      query.trinhDo,
    );
  }
  // Danh sách khóa học của giảng viên đang đăng nhập
  @Get('my')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GiangVien')
  findMyCourses(@Request() req: any) {
    return this.coursesService.findMyCourses(req.user.maNguoiDung);
  }

  // Chi tiết khóa học
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.coursesService.findOne(id);
  }

  // Giảng viên tạo khóa học
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GiangVien')
  create(@Request() req: any, @Body() dto: CreateCourseDto) {
    return this.coursesService.create(req.user.maNguoiDung, dto);
  }

  // Giảng viên cập nhật khóa học của mình
  @Put(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GiangVien')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: any,
    @Body() dto: UpdateCourseDto,
  ) {
    return this.coursesService.update(id, req.user.maNguoiDung, dto);
  }

  // Giảng viên xóa khóa học của mình
  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GiangVien')
  remove(@Param('id', ParseIntPipe) id: number, @Request() req: any) {
    return this.coursesService.remove(id, req.user.maNguoiDung);
  }
}
