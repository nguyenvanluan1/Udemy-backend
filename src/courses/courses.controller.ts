import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Patch,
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
import { RejectCourseDto } from './dto/reject-course.dto';
import { PaginationDto } from '../users/dto/pagination.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@Controller('courses')
export class CoursesController {
  constructor(private readonly coursesService: CoursesService) {}

  // Danh sách khóa học đã duyệt
  @Get()
  findAll(@Query() query: PaginationDto) {
    const page = Number(query.page) || 1;
    const limit = Number(query.limit) || 12;

    return this.coursesService.findAll(page, limit);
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

  // Giảng viên cập nhật khóa học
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

  // Giảng viên xóa khóa học
  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GiangVien')
  remove(@Param('id', ParseIntPipe) id: number, @Request() req: any) {
    return this.coursesService.remove(id, req.user.maNguoiDung);
  }

  // Giảng viên gửi khóa học để duyệt
  @Post(':id/submit')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GiangVien')
  submit(@Param('id', ParseIntPipe) id: number, @Request() req: any) {
    return this.coursesService.submit(id, req.user.maNguoiDung);
  }

  // Admin duyệt khóa học
  @Patch('admin/:id/approve')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin')
  approve(@Param('id', ParseIntPipe) id: number) {
    return this.coursesService.approve(id);
  }

  // Admin từ chối khóa học
  @Patch('admin/:id/reject')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin')
  reject(@Param('id', ParseIntPipe) id: number, @Body() dto: RejectCourseDto) {
    return this.coursesService.reject(id, dto.lyDoTuChoi);
  }
}
