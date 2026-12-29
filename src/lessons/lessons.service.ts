import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { CreateLessonDto } from './dto/create-lesson.dto';
import { UpdateLessonDto } from './dto/update-lesson.dto';
import { ReorderLessonsDto } from './dto/reorder-lessons.dto';
import { CertificatesService } from '../certificates/certificates.service';

@Injectable()
export class LessonsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly certificatesService: CertificatesService,
  ) {}
  // Kiểm tra chương và khóa học
  private async getSectionAndCourse(sectionId: number) {
    const section = await this.prisma.db.orm.public.ChuongHoc.where({
      maChuongHoc: sectionId,
    }).first();

    if (!section) {
      throw new NotFoundException('Chương học không tồn tại');
    }

    const course = await this.prisma.db.orm.public.KhoaHoc.where({
      maKhoaHoc: section.maKhoaHoc,
    }).first();

    if (!course) {
      throw new NotFoundException('Khóa học không tồn tại');
    }

    return { section, course };
  }

  // Kiểm tra quyền quản lý của giảng viên
  private async checkSectionInstructorAccess(
    sectionId: number,
    instructorId: number,
  ) {
    const { section, course } = await this.getSectionAndCourse(sectionId);

    if (course.maGiangVien !== instructorId) {
      throw new ForbiddenException('Bạn không có quyền quản lý chương học này');
    }

    return section;
  }

  // Kiểm tra học viên đã đăng ký khóa học
  private async checkStudentEnrollment(courseId: number, userId: number) {
    const studying = await this.prisma.db.orm.public.DangKyKhoaHoc.where({
      maNguoiDung: userId,
      maKhoaHoc: courseId,
      trangThai: 'DangHoc',
    }).first();

    if (studying) {
      return studying;
    }

    const completed = await this.prisma.db.orm.public.DangKyKhoaHoc.where({
      maNguoiDung: userId,
      maKhoaHoc: courseId,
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
  private async checkSectionViewAccess(sectionId: number, userId: number) {
    const { section, course } = await this.getSectionAndCourse(sectionId);

    // Giảng viên sở hữu khóa học được xem
    if (course.maGiangVien === userId) {
      return section;
    }

    // Học viên phải có đăng ký hợp lệ
    await this.checkStudentEnrollment(course.maKhoaHoc, userId);

    return section;
  }

  // Lấy danh sách bài học
  async findAll(sectionId: number, userId: number) {
    await this.checkSectionViewAccess(sectionId, userId);

    const lessons = await this.prisma.db.orm.public.BaiHoc.where({
      maChuongHoc: sectionId,
    }).all();

    return lessons.sort((a, b) => a.thuTu - b.thuTu);
  }

  // Lấy chi tiết bài học
  async findOne(id: number, userId: number) {
    const lesson = await this.prisma.db.orm.public.BaiHoc.where({
      maBaiHoc: id,
    }).first();

    if (!lesson) {
      throw new NotFoundException('Bài học không tồn tại');
    }

    await this.checkSectionViewAccess(lesson.maChuongHoc, userId);

    return lesson;
  }

  // Tạo bài học
  async create(sectionId: number, instructorId: number, dto: CreateLessonDto) {
    await this.checkSectionInstructorAccess(sectionId, instructorId);

    const duplicate = await this.prisma.db.orm.public.BaiHoc.where({
      maChuongHoc: sectionId,
      thuTu: dto.thuTu,
    }).first();

    if (duplicate) {
      throw new ConflictException('Thứ tự bài học đã tồn tại trong chương này');
    }

    return this.prisma.db.orm.public.BaiHoc.create({
      maChuongHoc: sectionId,
      tenBaiHoc: dto.tenBaiHoc,
      loaiBaiHoc: dto.loaiBaiHoc,
      duongDanNoiDung: dto.duongDanNoiDung ?? null,
      noiDungVanBan: dto.noiDungVanBan ?? null,
      thoiLuongGiay: dto.thoiLuongGiay ?? 0,
      laBaiHocXemThu: dto.laBaiHocXemThu ?? false,
      batBuocHoanThanh: dto.batBuocHoanThanh ?? true,
      thuTu: dto.thuTu,
    });
  }

  // Cập nhật bài học
  async update(id: number, instructorId: number, dto: UpdateLessonDto) {
    const lesson = await this.prisma.db.orm.public.BaiHoc.where({
      maBaiHoc: id,
    }).first();

    if (!lesson) {
      throw new NotFoundException('Bài học không tồn tại');
    }

    await this.checkSectionInstructorAccess(lesson.maChuongHoc, instructorId);

    if (dto.thuTu !== undefined) {
      const duplicate = await this.prisma.db.orm.public.BaiHoc.where({
        maChuongHoc: lesson.maChuongHoc,
        thuTu: dto.thuTu,
      }).first();

      if (duplicate && duplicate.maBaiHoc !== id) {
        throw new ConflictException(
          'Thứ tự bài học đã tồn tại trong chương này',
        );
      }
    }

    const updateData: Record<string, any> = {};

    if (dto.tenBaiHoc !== undefined) {
      updateData.tenBaiHoc = dto.tenBaiHoc;
    }

    if (dto.loaiBaiHoc !== undefined) {
      updateData.loaiBaiHoc = dto.loaiBaiHoc;
    }

    if (dto.duongDanNoiDung !== undefined) {
      updateData.duongDanNoiDung = dto.duongDanNoiDung;
    }

    if (dto.noiDungVanBan !== undefined) {
      updateData.noiDungVanBan = dto.noiDungVanBan;
    }

    if (dto.thoiLuongGiay !== undefined) {
      updateData.thoiLuongGiay = dto.thoiLuongGiay;
    }

    if (dto.laBaiHocXemThu !== undefined) {
      updateData.laBaiHocXemThu = dto.laBaiHocXemThu;
    }

    if (dto.batBuocHoanThanh !== undefined) {
      updateData.batBuocHoanThanh = dto.batBuocHoanThanh;
    }

    if (dto.thuTu !== undefined) {
      updateData.thuTu = dto.thuTu;
    }

    await this.prisma.db.orm.public.BaiHoc.where({
      maBaiHoc: id,
    }).update(updateData);

    return this.prisma.db.orm.public.BaiHoc.where({
      maBaiHoc: id,
    }).first();
  }

  // Xóa bài học

  // Xóa bài học
  async remove(id: number, instructorId: number) {
    const lesson = await this.prisma.db.orm.public.BaiHoc.where({
      maBaiHoc: id,
    }).first();

    if (!lesson) {
      throw new NotFoundException('Bài học không tồn tại');
    }

    await this.checkSectionInstructorAccess(lesson.maChuongHoc, instructorId);

    return this.prisma.db.transaction(async (tx) => {
      // Xóa tiến độ học tập của bài học
      await tx.orm.public.TienDoBaiHoc.where({
        maBaiHoc: id,
      }).delete();

      // Xóa bài học
      await tx.orm.public.BaiHoc.where({
        maBaiHoc: id,
      }).delete();

      // Lấy các bài học còn lại
      const remaining = await tx.orm.public.BaiHoc.where({
        maChuongHoc: lesson.maChuongHoc,
      }).all();

      const sortedLessons = remaining.sort((a, b) => a.thuTu - b.thuTu);

      // Đưa thứ tự về giá trị tạm để tránh trùng thứ tự
      for (const item of sortedLessons) {
        await tx.orm.public.BaiHoc.where({
          maBaiHoc: item.maBaiHoc,
        }).update({
          thuTu: -item.maBaiHoc,
        });
      }

      // Đánh lại thứ tự từ 1
      for (let i = 0; i < sortedLessons.length; i++) {
        await tx.orm.public.BaiHoc.where({
          maBaiHoc: sortedLessons[i].maBaiHoc,
        }).update({
          thuTu: i + 1,
        });
      }

      return {
        message: 'Xóa bài học và tiến độ học tập thành công',
      };
    });
  }

  // Sắp xếp lại bài học
  async reorder(
    sectionId: number,
    instructorId: number,
    dto: ReorderLessonsDto,
  ) {
    await this.checkSectionInstructorAccess(sectionId, instructorId);

    const lessons = await this.prisma.db.orm.public.BaiHoc.where({
      maChuongHoc: sectionId,
    }).all();

    if (lessons.length !== dto.lessonIds.length) {
      throw new BadRequestException('Danh sách bài học không đầy đủ');
    }

    const existingIds = lessons
      .map((lesson) => lesson.maBaiHoc)
      .sort((a, b) => a - b);

    const submittedIds = [...dto.lessonIds].sort((a, b) => a - b);

    if (existingIds.some((id, index) => id !== submittedIds[index])) {
      throw new BadRequestException(
        'Danh sách chứa bài học không thuộc chương này hoặc bị trùng',
      );
    }

    const orderedLessons = dto.lessonIds.map((id) =>
      lessons.find((lesson) => lesson.maBaiHoc === id),
    );

    await this.reorderRecords(orderedLessons);

    return this.findAll(sectionId, instructorId);
  }
  // Học viên đánh dấu hoàn thành bài học tài liệu hoặc văn bản.
  async completeLesson(lessonId: number, userId: number) {
    const lesson = await this.prisma.db.orm.public.BaiHoc.where({
      maBaiHoc: lessonId,
    }).first();

    if (!lesson) {
      throw new NotFoundException('Bài học không tồn tại');
    }

    // Không cho đánh dấu hoàn thành video bằng API này.
    if (lesson.loaiBaiHoc === 'Video') {
      throw new BadRequestException(
        'Bài học video phải được hoàn thành thông qua hệ thống theo dõi video',
      );
    }

    if (lesson.loaiBaiHoc !== 'TaiLieu' && lesson.loaiBaiHoc !== 'VanBan') {
      throw new BadRequestException('Loại bài học không hợp lệ');
    }

    const { course } = await this.getSectionAndCourse(lesson.maChuongHoc);

    // Chỉ học viên đã đăng ký khóa học mới được hoàn thành bài học.
    await this.checkStudentEnrollment(course.maKhoaHoc, userId);

    const existingProgress = await this.prisma.db.orm.public.TienDoBaiHoc.where(
      {
        maNguoiDung: userId,
        maBaiHoc: lessonId,
      },
    ).first();

    const now = new Date();

    if (existingProgress) {
      await this.prisma.db.orm.public.TienDoBaiHoc.where({
        maTienDo: existingProgress.maTienDo,
      }).update({
        daHoanThanh: true,
        phanTramDaXem: 100,
        ngayHoanThanh: existingProgress.ngayHoanThanh ?? now,
        lanTruyCapCuoi: now,
      });
    } else {
      await this.prisma.db.orm.public.TienDoBaiHoc.create({
        maNguoiDung: userId,
        maBaiHoc: lessonId,
        daHoanThanh: true,
        viTriXemCuoi: 0,
        phanTramDaXem: 100,
        ngayHoanThanh: now,
        lanTruyCapCuoi: now,
      });
    }

    // Kiểm tra điều kiện cấp chứng chỉ.
    const certificate = await this.certificatesService.issueIfEligible(
      userId,
      course.maKhoaHoc,
    );

    return {
      success: true,
      message: 'Đã hoàn thành bài học',
      lessonId,
      isCompleted: true,
      certificate,
    };
  }
  // Cập nhật thứ tự, tránh trùng unique maChuongHoc + thuTu
  private async reorderRecords(lessons: any[]) {
    for (const lesson of lessons) {
      await this.prisma.db.orm.public.BaiHoc.where({
        maBaiHoc: lesson.maBaiHoc,
      }).update({
        thuTu: -lesson.maBaiHoc,
      });
    }

    for (let i = 0; i < lessons.length; i++) {
      await this.prisma.db.orm.public.BaiHoc.where({
        maBaiHoc: lessons[i].maBaiHoc,
      }).update({
        thuTu: i + 1,
      });
    }
  }
}
