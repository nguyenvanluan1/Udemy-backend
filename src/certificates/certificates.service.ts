import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CertificatesService {
  constructor(private readonly prisma: PrismaService) {}

  // Kiểm tra học viên còn quyền truy cập khóa học.
  private async checkEnrollment(userId: number, courseId: number) {
    const enrollment =
      (await this.prisma.db.orm.public.DangKyKhoaHoc.where({
        maNguoiDung: userId,
        maKhoaHoc: courseId,
        trangThai: 'DangHoc',
      }).first()) ||
      (await this.prisma.db.orm.public.DangKyKhoaHoc.where({
        maNguoiDung: userId,
        maKhoaHoc: courseId,
        trangThai: 'HoanThanh',
      }).first());

    if (!enrollment) {
      throw new ForbiddenException(
        'Bạn chưa đăng ký hoặc không còn quyền truy cập khóa học này',
      );
    }

    return enrollment;
  }

  // Lấy thông tin khóa học, học viên và giảng viên.
  private async getCertificateData(certificate: any, userId: number) {
    const course = await this.prisma.db.orm.public.KhoaHoc.where({
      maKhoaHoc: certificate.maKhoaHoc,
    }).first();

    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học');
    }

    const student = await this.prisma.db.orm.public.NguoiDung.where({
      maNguoiDung: userId,
    }).first();

    const instructor = await this.prisma.db.orm.public.NguoiDung.where({
      maNguoiDung: course.maGiangVien,
    }).first();

    if (!student || !instructor) {
      throw new NotFoundException('Không tìm thấy thông tin người dùng');
    }

    const sections = await this.prisma.db.orm.public.ChuongHoc.where({
      maKhoaHoc: course.maKhoaHoc,
    }).all();

    const lessons = [];

    for (const section of sections) {
      const sectionLessons = await this.prisma.db.orm.public.BaiHoc.where({
        maChuongHoc: section.maChuongHoc,
        batBuocHoanThanh: true,
        laBaiHocXemThu: false,
      }).all();

      lessons.push(...sectionLessons);
    }

    const progresses = await this.prisma.db.orm.public.TienDoBaiHoc.where({
      maNguoiDung: userId,
    }).all();

    const completedIds = new Set(
      progresses
        .filter((progress: any) => progress.daHoanThanh)
        .map((progress: any) => progress.maBaiHoc),
    );

    return {
      maChungChi: certificate.maChungChi,
      maChungChiCode: certificate.maChungChiCode,
      maKhoaHoc: course.maKhoaHoc,
      tenKhoaHoc: course.tenKhoaHoc,
      tenGiangVien: instructor.hoTen,
      tenHocVien: student.hoTen,
      tongSoBaiHoc: lessons.length,
      soBaiDaHoanThanh: lessons.filter((lesson: any) =>
        completedIds.has(lesson.maBaiHoc),
      ).length,
      ngayCap: certificate.ngayCap,
    };
  }

  // Kiểm tra điều kiện và cấp chứng chỉ nếu học viên hoàn thành khóa học.
  async issueIfEligible(userId: number, courseId: number) {
    await this.checkEnrollment(userId, courseId);

    // Nếu đã có chứng chỉ thì giữ nguyên chứng chỉ cũ.
    const existing = await this.prisma.db.orm.public.ChungChi.where({
      maNguoiDung: userId,
      maKhoaHoc: courseId,
    }).first();

    if (existing) {
      return existing;
    }

    const course = await this.prisma.db.orm.public.KhoaHoc.where({
      maKhoaHoc: courseId,
    }).first();

    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học');
    }

    const sections = await this.prisma.db.orm.public.ChuongHoc.where({
      maKhoaHoc: courseId,
    }).all();

    const requiredLessons = [];

    for (const section of sections) {
      const lessons = await this.prisma.db.orm.public.BaiHoc.where({
        maChuongHoc: section.maChuongHoc,
        batBuocHoanThanh: true,
        laBaiHocXemThu: false,
      }).all();

      requiredLessons.push(...lessons);
    }

    if (requiredLessons.length === 0) {
      return null;
    }

    const progresses = await this.prisma.db.orm.public.TienDoBaiHoc.where({
      maNguoiDung: userId,
    }).all();

    const completedIds = new Set(
      progresses
        .filter((progress: any) => progress.daHoanThanh)
        .map((progress: any) => progress.maBaiHoc),
    );

    const allCompleted = requiredLessons.every((lesson: any) =>
      completedIds.has(lesson.maBaiHoc),
    );

    if (!allCompleted) {
      return null;
    }

    const maChungChiCode = `UDEMY-${courseId}-${randomBytes(3).toString('hex').toUpperCase()}`;

    try {
      return await this.prisma.db.orm.public.ChungChi.create({
        maNguoiDung: userId,
        maKhoaHoc: courseId,
        maChungChiCode,
      });
    } catch (error) {
      // Nếu một yêu cầu khác đã cấp chứng chỉ đồng thời, lấy chứng chỉ đã tồn tại.
      const certificate = await this.prisma.db.orm.public.ChungChi.where({
        maNguoiDung: userId,
        maKhoaHoc: courseId,
      }).first();

      if (certificate) {
        return certificate;
      }

      throw error;
    }
  }

  // GET /certificates/my
  async getMyCertificates(userId: number) {
    const certificates = await this.prisma.db.orm.public.ChungChi.where({
      maNguoiDung: userId,
    }).all();

    const result = [];

    for (const certificate of certificates) {
      result.push(await this.getCertificateData(certificate, userId));
    }

    return result;
  }

  // GET /courses/:id/certificate
  async getCourseCertificate(userId: number, courseId: number) {
    const certificate = await this.prisma.db.orm.public.ChungChi.where({
      maNguoiDung: userId,
      maKhoaHoc: courseId,
    }).first();

    if (!certificate) {
      throw new NotFoundException(
        'Bạn chưa được cấp chứng chỉ cho khóa học này',
      );
    }

    return this.getCertificateData(certificate, userId);
  }
}
