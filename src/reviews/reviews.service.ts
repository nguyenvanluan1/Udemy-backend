import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';

@Injectable()
export class ReviewsService {
  constructor(private prisma: PrismaService) {}

  // Học viên tạo đánh giá cho khóa học
  async create(maNguoiDung: number, maKhoaHoc: number, dto: CreateReviewDto) {
    const course = await this.prisma.db.orm.public.KhoaHoc.where({
      maKhoaHoc,
    }).first();

    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học');
    }

    const enrollment = await this.prisma.db.orm.public.DangKyKhoaHoc.where({
      maNguoiDung,
      maKhoaHoc,
    }).first();

    if (!enrollment) {
      throw new ForbiddenException(
        'Bạn cần đăng ký khóa học trước khi đánh giá',
      );
    }

    const existingReview = await this.prisma.db.orm.public.DanhGia.where({
      maNguoiDung,
      maKhoaHoc,
    }).first();

    if (existingReview) {
      throw new ConflictException('Bạn đã đánh giá khóa học này');
    }

    if (dto.soSao < 1 || dto.soSao > 5) {
      throw new BadRequestException('Số sao phải từ 1 đến 5');
    }

    return this.prisma.db.orm.public.DanhGia.create({
      maNguoiDung,
      maKhoaHoc,
      soSao: dto.soSao,
      binhLuan: dto.binhLuan,
    });
  }

  // Xem danh sách đánh giá của khóa học
  async findByCourse(maKhoaHoc: number) {
    const course = await this.prisma.db.orm.public.KhoaHoc.where({
      maKhoaHoc,
    }).first();

    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học');
    }

    return this.prisma.db.orm.public.DanhGia.where({
      maKhoaHoc,
      trangThai: 'HienThi',
    })
      .include('nguoiDung', (u) =>
        u.select('maNguoiDung', 'hoTen', 'anhDaiDien'),
      )
      .all();
  }

  // Học viên sửa đánh giá của chính mình
  async update(maDanhGia: number, maNguoiDung: number, dto: UpdateReviewDto) {
    const review = await this.prisma.db.orm.public.DanhGia.where({
      maDanhGia,
    }).first();

    if (!review) {
      throw new NotFoundException('Không tìm thấy đánh giá');
    }

    if (review.maNguoiDung !== maNguoiDung) {
      throw new ForbiddenException('Bạn không có quyền sửa đánh giá này');
    }

    return this.prisma.db.orm.public.DanhGia.where({ maDanhGia }).update({
      ...(dto.soSao !== undefined && { soSao: dto.soSao }),
      ...(dto.binhLuan !== undefined && { binhLuan: dto.binhLuan }),
    });
  }

  // Học viên xóa đánh giá của chính mình
  async remove(maDanhGia: number, maNguoiDung: number) {
    const review = await this.prisma.db.orm.public.DanhGia.where({
      maDanhGia,
    }).first();

    if (!review) {
      throw new NotFoundException('Không tìm thấy đánh giá');
    }

    if (review.maNguoiDung !== maNguoiDung) {
      throw new ForbiddenException('Bạn không có quyền xóa đánh giá này');
    }

    return this.prisma.db.orm.public.DanhGia.where({ maDanhGia }).delete();
  }

  // Admin xóa đánh giá vi phạm
  async adminRemove(maDanhGia: number) {
    const review = await this.prisma.db.orm.public.DanhGia.where({
      maDanhGia,
    }).first();

    if (!review) {
      throw new NotFoundException('Không tìm thấy đánh giá');
    }

    return this.prisma.db.orm.public.DanhGia.where({ maDanhGia }).delete();
  }
}
