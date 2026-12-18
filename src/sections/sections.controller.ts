import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Patch,
  UseGuards,
  Request,
  Body,
  Param,
  ParseIntPipe,
} from '@nestjs/common';

import { SectionsService } from './sections.service';
import { CreateSectionDto } from './dto/create-section.dto';
import { UpdateSectionDto } from './dto/update-section.dto';
import { ReorderSectionDto } from './dto/reorder-section.dto';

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
export class SectionsController {
  constructor(private readonly sectionsService: SectionsService) {}

  // Giảng viên sở hữu khóa học hoặc học viên đã đăng ký được xem chương
  @Get('courses/:courseId/sections')
  @Roles('GiangVien', 'HocVien')
  findAll(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.sectionsService.findAll(courseId, req.user.maNguoiDung);
  }

  // Chỉ giảng viên được thêm chương
  @Post('courses/:courseId/sections')
  @Roles('GiangVien')
  create(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Request() req: AuthenticatedRequest,
    @Body() dto: CreateSectionDto,
  ) {
    return this.sectionsService.create(courseId, req.user.maNguoiDung, dto);
  }

  // Chỉ giảng viên được cập nhật chương
  @Put('sections/:id')
  @Roles('GiangVien')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: AuthenticatedRequest,
    @Body() dto: UpdateSectionDto,
  ) {
    return this.sectionsService.update(id, req.user.maNguoiDung, dto);
  }

  // Chỉ giảng viên được xóa chương
  @Delete('sections/:id')
  @Roles('GiangVien')
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.sectionsService.remove(id, req.user.maNguoiDung);
  }

  // Chỉ giảng viên được sắp xếp chương
  @Patch('courses/:courseId/sections/reorder')
  @Roles('GiangVien')
  reorder(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Request() req: AuthenticatedRequest,
    @Body() dto: ReorderSectionDto,
  ) {
    return this.sectionsService.reorder(courseId, req.user.maNguoiDung, dto);
  }
}
