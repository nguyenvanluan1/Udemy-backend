import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { CreateCourseDto } from './dto/create-course.dto';
import { UpdateCourseDto } from './dto/update-course.dto';

@Injectable()
export class CoursesService {
  constructor(private prisma: PrismaService) {}

  // Lấy danh sách khóa học đã được duyệt
  // Lấy danh sách khóa học đã được duyệt
  async findAll(page = 1, limit = 12) {
    const allCourses = await this.prisma.db.orm.public.KhoaHoc.where({
      trangThai: 'DaDuyet',
    })
      .include('giangVien')
      .all();

    const total = allCourses.length;
    const totalPages = Math.ceil(total / limit);
    const startIndex = (page - 1) * limit;

    const items = allCourses
      .slice(startIndex, startIndex + limit)
      .map((course) => ({
        id: course.maKhoaHoc,
        title: course.tenKhoaHoc,
        slug: course.duongDan,
        thumbnailUrl: course.anhBia,
        price: Number(course.giaKhuyenMai ?? course.giaGoc),
        instructor: {
          id: course.giangVien.maNguoiDung,
          fullName: course.giangVien.hoTen,
        },
      }));

    return {
      items,
      total,
      page,
      limit,
    };
  }

  // Lấy chi tiết một khóa học
  async findOne(id: number) {
    const course = await this.prisma.db.orm.public.KhoaHoc.where({
      maKhoaHoc: id,
      trangThai: 'DaDuyet',
    }).first();

    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học');
    }

    return course;
  }

  // Lấy danh sách khóa học của giảng viên
  async findMyCourses(maGiangVien: number) {
    return this.prisma.db.orm.public.KhoaHoc.where({ maGiangVien }).all();
  }

  // Tạo khóa học mới
  async create(maGiangVien: number, dto: CreateCourseDto) {
    const category = await this.prisma.db.orm.public.DanhMuc.where({
      maDanhMuc: dto.maDanhMuc,
    }).first();

    if (!category) {
      throw new NotFoundException('Danh mục không tồn tại');
    }

    const slug = await this.prisma.db.orm.public.KhoaHoc.where({
      duongDan: dto.duongDan,
    }).first();

    if (slug) {
      throw new ConflictException('Đường dẫn khóa học đã tồn tại');
    }

    if (
      dto.giaKhuyenMai !== undefined &&
      dto.giaGoc !== undefined &&
      dto.giaKhuyenMai > dto.giaGoc
    ) {
      throw new BadRequestException(
        'Giá khuyến mãi không được lớn hơn giá gốc',
      );
    }

    const courseData = {
      maGiangVien,
      maDanhMuc: dto.maDanhMuc,
      tenKhoaHoc: dto.tenKhoaHoc,
      duongDan: dto.duongDan,
      giaGoc: String(dto.giaGoc ?? 0),
      trangThai: 'BanNhap' as const,

      ...(dto.moTaNgan !== undefined && {
        moTaNgan: dto.moTaNgan,
      }),

      ...(dto.moTaChiTiet !== undefined && {
        moTaChiTiet: dto.moTaChiTiet,
      }),

      ...(dto.anhBia !== undefined && {
        anhBia: dto.anhBia,
      }),

      ...(dto.giaKhuyenMai !== undefined && {
        giaKhuyenMai: String(dto.giaKhuyenMai),
      }),

      ...(dto.trinhDo !== undefined && {
        trinhDo: dto.trinhDo,
      }),
    };

    return this.prisma.db.orm.public.KhoaHoc.create(courseData);
  }

  // Cập nhật khóa học
  async update(id: number, maGiangVien: number, dto: UpdateCourseDto) {
    const course = await this.prisma.db.orm.public.KhoaHoc.where({
      maKhoaHoc: id,
    }).first();

    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học');
    }

    if (course.maGiangVien !== maGiangVien) {
      throw new ForbiddenException('Bạn không có quyền sửa khóa học này');
    }

    if (course.trangThai === 'ChoDuyet' || course.trangThai === 'DaDuyet') {
      throw new BadRequestException(
        'Không thể sửa khóa học đang chờ duyệt hoặc đã được duyệt',
      );
    }

    if (dto.maDanhMuc !== undefined) {
      const category = await this.prisma.db.orm.public.DanhMuc.where({
        maDanhMuc: dto.maDanhMuc,
      }).first();

      if (!category) {
        throw new NotFoundException('Danh mục không tồn tại');
      }
    }

    if (dto.duongDan && dto.duongDan !== course.duongDan) {
      const slug = await this.prisma.db.orm.public.KhoaHoc.where({
        duongDan: dto.duongDan,
      }).first();

      if (slug) {
        throw new ConflictException('Đường dẫn khóa học đã tồn tại');
      }
    }

    const giaGoc = dto.giaGoc ?? Number(course.giaGoc);

    const giaKhuyenMai =
      dto.giaKhuyenMai !== undefined
        ? dto.giaKhuyenMai
        : course.giaKhuyenMai === null
          ? undefined
          : Number(course.giaKhuyenMai);

    if (giaKhuyenMai !== undefined && giaKhuyenMai > giaGoc) {
      throw new BadRequestException(
        'Giá khuyến mãi không được lớn hơn giá gốc',
      );
    }

    const updateData = {
      ...(dto.tenKhoaHoc !== undefined && {
        tenKhoaHoc: dto.tenKhoaHoc,
      }),

      ...(dto.maDanhMuc !== undefined && {
        maDanhMuc: dto.maDanhMuc,
      }),

      ...(dto.duongDan !== undefined && {
        duongDan: dto.duongDan,
      }),

      ...(dto.moTaNgan !== undefined && {
        moTaNgan: dto.moTaNgan,
      }),

      ...(dto.moTaChiTiet !== undefined && {
        moTaChiTiet: dto.moTaChiTiet,
      }),

      ...(dto.anhBia !== undefined && {
        anhBia: dto.anhBia,
      }),

      ...(dto.giaGoc !== undefined && {
        giaGoc: String(dto.giaGoc),
      }),

      ...(dto.giaKhuyenMai !== undefined && {
        giaKhuyenMai: String(dto.giaKhuyenMai),
      }),

      ...(dto.trinhDo !== undefined && {
        trinhDo: dto.trinhDo,
      }),
    };

    return this.prisma.db.orm.public.KhoaHoc.where({ maKhoaHoc: id }).update(
      updateData,
    );
  }

  // Xóa khóa học
  async remove(id: number, maGiangVien: number) {
    const course = await this.prisma.db.orm.public.KhoaHoc.where({
      maKhoaHoc: id,
    }).first();

    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học');
    }

    if (course.maGiangVien !== maGiangVien) {
      throw new ForbiddenException('Bạn không có quyền xóa khóa học này');
    }

    if (course.trangThai === 'DaDuyet') {
      throw new BadRequestException('Không thể xóa khóa học đã được duyệt');
    }

    return this.prisma.db.orm.public.KhoaHoc.where({ maKhoaHoc: id }).delete();
  }

  // Gửi khóa học lên Admin duyệt
  async submit(id: number, maGiangVien: number) {
    const course = await this.prisma.db.orm.public.KhoaHoc.where({
      maKhoaHoc: id,
    }).first();

    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học');
    }

    if (course.maGiangVien !== maGiangVien) {
      throw new ForbiddenException('Bạn không có quyền gửi duyệt khóa học này');
    }

    if (course.trangThai !== 'BanNhap' && course.trangThai !== 'TuChoi') {
      throw new BadRequestException(
        'Khóa học không thể gửi duyệt ở trạng thái hiện tại',
      );
    }

    return this.prisma.db.orm.public.KhoaHoc.where({ maKhoaHoc: id }).update({
      trangThai: 'ChoDuyet',
      lyDoTuChoi: null,
    });
  }

  // Admin duyệt khóa học
  async approve(id: number) {
    const course = await this.prisma.db.orm.public.KhoaHoc.where({
      maKhoaHoc: id,
    }).first();

    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học');
    }

    if (course.trangThai !== 'ChoDuyet') {
      throw new BadRequestException('Khóa học không ở trạng thái chờ duyệt');
    }

    return this.prisma.db.orm.public.KhoaHoc.where({ maKhoaHoc: id }).update({
      trangThai: 'DaDuyet',
      ngayXuatBan: new Date(),
      lyDoTuChoi: null,
    });
  }

  // Admin từ chối khóa học
  async reject(id: number, lyDoTuChoi: string) {
    const course = await this.prisma.db.orm.public.KhoaHoc.where({
      maKhoaHoc: id,
    }).first();

    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học');
    }

    if (course.trangThai !== 'ChoDuyet') {
      throw new BadRequestException('Khóa học không ở trạng thái chờ duyệt');
    }

    return this.prisma.db.orm.public.KhoaHoc.where({ maKhoaHoc: id }).update({
      trangThai: 'TuChoi',
      lyDoTuChoi,
    });
  }
}
