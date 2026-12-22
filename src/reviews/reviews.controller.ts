import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';

import { ReviewsService } from './reviews.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';

import { CurrentUser } from '../common/auth/current-user.decorator';
import type { AuthUser } from '../common/auth/auth.types';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { RolesGuard } from '../common/auth/roles.guard';
import { Roles, Public } from '../common/auth/roles.decorator';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  // Học viên tạo đánh giá
  @Post('courses/:id/reviews')
  @Roles('Student')
  create(
    @Param('id', ParseIntPipe) maKhoaHoc: number,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateReviewDto,
  ) {
    return this.reviewsService.create(user.maNguoiDung, maKhoaHoc, dto);
  }

  // Xem đánh giá công khai của khóa học
  @Get('courses/:id/reviews')
  @Public()
  findByCourse(@Param('id', ParseIntPipe) maKhoaHoc: number) {
    return this.reviewsService.findByCourse(maKhoaHoc);
  }

  // Học viên sửa đánh giá của mình
  @Patch('reviews/:id')
  @Roles('Student')
  update(
    @Param('id', ParseIntPipe) maDanhGia: number,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateReviewDto,
  ) {
    return this.reviewsService.update(maDanhGia, user.maNguoiDung, dto);
  }

  // Học viên xóa đánh giá của mình
  @Delete('reviews/:id')
  @Roles('Student')
  remove(
    @Param('id', ParseIntPipe) maDanhGia: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reviewsService.remove(maDanhGia, user.maNguoiDung);
  }

  // Admin xóa đánh giá vi phạm
  @Delete('admin/reviews/:id')
  @Roles('Admin')
  adminRemove(@Param('id', ParseIntPipe) maDanhGia: number) {
    return this.reviewsService.adminRemove(maDanhGia);
  }
}
