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
@Roles('GiangVien', 'Admin')
export class SectionsController {
  constructor(private readonly sectionsService: SectionsService) {}

  // Lấy danh sách chương của khóa học
  @Get('courses/:courseId/sections')
  findAll(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.sectionsService.findAll(courseId, req.user.maNguoiDung);
  }

  // Thêm chương mới
  @Post('courses/:courseId/sections')
  create(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Request() req: AuthenticatedRequest,
    @Body() dto: CreateSectionDto,
  ) {
    return this.sectionsService.create(courseId, req.user.maNguoiDung, dto);
  }

  // Cập nhật chương
  @Put('sections/:id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: AuthenticatedRequest,
    @Body() dto: UpdateSectionDto,
  ) {
    return this.sectionsService.update(id, req.user.maNguoiDung, dto);
  }

  // Xóa chương
  @Delete('sections/:id')
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.sectionsService.remove(id, req.user.maNguoiDung);
  }

  // Sắp xếp chương
  @Patch('courses/:courseId/sections/reorder')
  reorder(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Request() req: AuthenticatedRequest,
    @Body() dto: ReorderSectionDto,
  ) {
    return this.sectionsService.reorder(courseId, req.user.maNguoiDung, dto);
  }
}
