import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { CreateSectionDto } from './dto/create-section.dto';
import { UpdateSectionDto } from './dto/update-section.dto';
import { ReorderSectionDto } from './dto/reorder-section.dto';

@Injectable()
export class SectionsService {
  constructor(private prisma: PrismaService) {}

  // Kiểm tra khóa học tồn tại
  private async getCourse(maKhoaHoc: number) {
    const course = await this.prisma.db.orm.public.KhoaHoc.where({
      maKhoaHoc,
    }).first();

    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học');
    }

    return course;
  }

  // Kiểm tra quyền quản lý của giảng viên
  private async checkCourseAccess(maKhoaHoc: number, maGiangVien: number) {
    const course = await this.getCourse(maKhoaHoc);

    if (course.maGiangVien !== maGiangVien) {
      throw new ForbiddenException(
        'Bạn không có quyền quản lý chương của khóa học này',
      );
    }

    return course;
  }

  // Kiểm tra học viên đã đăng ký khóa học
  private async checkStudentEnrollment(maKhoaHoc: number, maNguoiDung: number) {
    const studying = await this.prisma.db.orm.public.DangKyKhoaHoc.where({
      maNguoiDung,
      maKhoaHoc,
      trangThai: 'DangHoc',
    }).first();

    if (studying) {
      return studying;
    }

    const completed = await this.prisma.db.orm.public.DangKyKhoaHoc.where({
      maNguoiDung,
      maKhoaHoc,
      trangThai: 'HoanThanh',
    }).first();

    if (completed) {
      return completed;
    }

    throw new ForbiddenException(
      'Bạn chưa đăng ký hoặc không còn quyền truy cập khóa học này',
    );
  }

  // Kiểm tra quyền xem chương của giảng viên hoặc học viên
  private async checkCourseViewAccess(maKhoaHoc: number, maNguoiDung: number) {
    const course = await this.getCourse(maKhoaHoc);

    // Giảng viên sở hữu khóa học được xem
    if (course.maGiangVien === maNguoiDung) {
      return course;
    }

    // Học viên phải có đăng ký hợp lệ
    await this.checkStudentEnrollment(maKhoaHoc, maNguoiDung);

    return course;
  }

  // Lấy danh sách chương của khóa học
  async findAll(maKhoaHoc: number, maNguoiDung: number) {
    await this.checkCourseViewAccess(maKhoaHoc, maNguoiDung);

    const sections = await this.prisma.db.orm.public.ChuongHoc.where({
      maKhoaHoc,
    }).all();

    return sections.sort((a, b) => a.thuTu - b.thuTu);
  }

  // Thêm chương mới
  async create(maKhoaHoc: number, maGiangVien: number, dto: CreateSectionDto) {
    await this.checkCourseAccess(maKhoaHoc, maGiangVien);

    const existingSection = await this.prisma.db.orm.public.ChuongHoc.where({
      maKhoaHoc,
      thuTu: dto.thuTu,
    }).first();

    if (existingSection) {
      throw new ConflictException('Thứ tự chương đã tồn tại');
    }

    return this.prisma.db.orm.public.ChuongHoc.create({
      maKhoaHoc,
      tenChuong: dto.tenChuong,
      thuTu: dto.thuTu,
    });
  }

  // Cập nhật chương
  async update(id: number, maGiangVien: number, dto: UpdateSectionDto) {
    const section = await this.prisma.db.orm.public.ChuongHoc.where({
      maChuongHoc: id,
    }).first();

    if (!section) {
      throw new NotFoundException('Không tìm thấy chương học');
    }

    await this.checkCourseAccess(section.maKhoaHoc, maGiangVien);

    const updateData = {
      ...(dto.tenChuong !== undefined && {
        tenChuong: dto.tenChuong,
      }),
    };

    if (dto.thuTu !== undefined && dto.thuTu !== section.thuTu) {
      const sections = await this.prisma.db.orm.public.ChuongHoc.where({
        maKhoaHoc: section.maKhoaHoc,
      }).all();

      const sortedSections = sections.sort((a, b) => a.thuTu - b.thuTu);

      if (dto.thuTu < 1 || dto.thuTu > sortedSections.length) {
        throw new BadRequestException('Thứ tự chương không hợp lệ');
      }

      const currentIndex = sortedSections.findIndex(
        (item) => item.maChuongHoc === id,
      );

      const [movingSection] = sortedSections.splice(currentIndex, 1);

      sortedSections.splice(dto.thuTu - 1, 0, movingSection);

      // Chuyển tạm sang thứ tự âm để tránh trùng khóa unique
      for (const item of sortedSections) {
        await this.prisma.db.orm.public.ChuongHoc.where({
          maChuongHoc: item.maChuongHoc,
        }).update({
          thuTu: -item.maChuongHoc,
        });
      }

      // Cập nhật lại thứ tự chính thức
      for (let i = 0; i < sortedSections.length; i++) {
        await this.prisma.db.orm.public.ChuongHoc.where({
          maChuongHoc: sortedSections[i].maChuongHoc,
        }).update({
          thuTu: i + 1,
        });
      }
    }

    if (dto.tenChuong !== undefined) {
      return this.prisma.db.orm.public.ChuongHoc.where({
        maChuongHoc: id,
      }).update(updateData);
    }

    return this.prisma.db.orm.public.ChuongHoc.where({
      maChuongHoc: id,
    }).first();
  }

  // Xóa chương
  async remove(id: number, maGiangVien: number) {
    const section = await this.prisma.db.orm.public.ChuongHoc.where({
      maChuongHoc: id,
    })
      .include('baiHoc')
      .first();

    if (!section) {
      throw new NotFoundException('Không tìm thấy chương học');
    }

    await this.checkCourseAccess(section.maKhoaHoc, maGiangVien);

    if (section.baiHoc.length > 0) {
      throw new BadRequestException('Không thể xóa chương đang có bài học');
    }

    return this.prisma.db.orm.public.ChuongHoc.where({
      maChuongHoc: id,
    }).delete();
  }

  // Sắp xếp lại danh sách chương
  async reorder(
    maKhoaHoc: number,
    maGiangVien: number,
    dto: ReorderSectionDto,
  ) {
    await this.checkCourseAccess(maKhoaHoc, maGiangVien);

    const sections = await this.prisma.db.orm.public.ChuongHoc.where({
      maKhoaHoc,
    }).all();

    if (dto.sectionIds.length !== sections.length) {
      throw new BadRequestException('Danh sách chương không đầy đủ');
    }

    const currentIds = sections
      .map((section) => section.maChuongHoc)
      .sort((a, b) => a - b);

    const requestedIds = [...dto.sectionIds].sort((a, b) => a - b);

    if (currentIds.some((id, index) => id !== requestedIds[index])) {
      throw new BadRequestException(
        'Danh sách chứa chương không hợp lệ hoặc bị trùng',
      );
    }

    // Chuyển tạm sang thứ tự âm
    for (const section of sections) {
      await this.prisma.db.orm.public.ChuongHoc.where({
        maChuongHoc: section.maChuongHoc,
      }).update({
        thuTu: -section.maChuongHoc,
      });
    }

    // Gán thứ tự mới theo danh sách nhận được
    for (let i = 0; i < dto.sectionIds.length; i++) {
      await this.prisma.db.orm.public.ChuongHoc.where({
        maChuongHoc: dto.sectionIds[i],
      }).update({
        thuTu: i + 1,
      });
    }

    const result = await this.prisma.db.orm.public.ChuongHoc.where({
      maKhoaHoc,
    }).all();

    return result.sort((a, b) => a.thuTu - b.thuTu);
  }
}
