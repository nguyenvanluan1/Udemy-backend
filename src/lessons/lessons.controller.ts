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
@Roles('GiangVien', 'Admin')
export class LessonsController {
  constructor(private readonly lessonsService: LessonsService) {}

  // Danh sách bài học trong chương
  @Get('sections/:sectionId/lessons')
  findAll(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.lessonsService.findAll(sectionId, req.user.maNguoiDung);
  }

  // Chi tiết bài học
  @Get('lessons/:id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.lessonsService.findOne(id, req.user.maNguoiDung);
  }

  // Tạo bài học
  @Post('sections/:sectionId/lessons')
  create(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Body() dto: CreateLessonDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.lessonsService.create(sectionId, req.user.maNguoiDung, dto);
  }

  // Cập nhật bài học
  @Put('lessons/:id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateLessonDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.lessonsService.update(id, req.user.maNguoiDung, dto);
  }

  // Xóa bài học
  @Delete('lessons/:id')
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.lessonsService.remove(id, req.user.maNguoiDung);
  }

  // Sắp xếp bài học
  @Patch('sections/:sectionId/lessons/reorder')
  reorder(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Body() dto: ReorderLessonsDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.lessonsService.reorder(sectionId, req.user.maNguoiDung, dto);
  }
}
