import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Patch,
  Param,
  Body,
  Request,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';

import { LessonsService } from './lessons.service';
import { CreateLessonDto } from './dto/create-lesson.dto';
import { UpdateLessonDto } from './dto/update-lesson.dto';
import { ReorderLessonsDto } from './dto/reorder-lessons.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

interface AuthenticatedRequest {
  user: {
    maNguoiDung: number;
  };
}

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class LessonsController {
  constructor(private readonly lessonsService: LessonsService) {}

  // Giảng viên sở hữu khóa học hoặc học viên đã đăng ký được xem danh sách
  @Get('sections/:sectionId/lessons')
  @Roles('GiangVien', 'HocVien')
  findAll(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.lessonsService.findAll(sectionId, req.user.maNguoiDung);
  }

  // Giảng viên sở hữu khóa học hoặc học viên đã đăng ký được xem chi tiết
  @Get('lessons/:id')
  @Roles('GiangVien', 'HocVien')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.lessonsService.findOne(id, req.user.maNguoiDung);
  }

  // Chỉ giảng viên được tạo bài học
  @Post('sections/:sectionId/lessons')
  @Roles('GiangVien')
  create(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Body() dto: CreateLessonDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.lessonsService.create(sectionId, req.user.maNguoiDung, dto);
  }
  // Học viên đánh dấu hoàn thành bài học tài liệu hoặc văn bản.
  @Post('lessons/:lessonId/complete')
  @Roles('HocVien')
  completeLesson(
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.lessonsService.completeLesson(lessonId, req.user.maNguoiDung);
  }
  // Chỉ giảng viên được cập nhật bài học
  @Put('lessons/:id')
  @Roles('GiangVien')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateLessonDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.lessonsService.update(id, req.user.maNguoiDung, dto);
  }

  // Chỉ giảng viên được xóa bài học
  @Delete('lessons/:id')
  @Roles('GiangVien')
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.lessonsService.remove(id, req.user.maNguoiDung);
  }

  // Chỉ giảng viên được sắp xếp bài học
  @Patch('sections/:sectionId/lessons/reorder')
  @Roles('GiangVien')
  reorder(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Body() dto: ReorderLessonsDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.lessonsService.reorder(sectionId, req.user.maNguoiDung, dto);
  }
}
