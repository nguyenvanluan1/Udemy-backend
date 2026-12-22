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

  async findAll(
    page = 1,
    limit = 12,
    keyword?: string,
    maDanhMuc?: number,
    trinhDo?: string,
  ) {
    const searchKeyword = keyword?.trim();
    const searchLevel = trinhDo?.trim();

    let query = this.prisma.db.orm.public.KhoaHoc.where({
      trangThai: 'DaDuyet',
    });

    if (searchKeyword) {
      query = query.where((course) =>
        course.tenKhoaHoc.ilike(`%${searchKeyword}%`),
      );
    }

    if (maDanhMuc !== undefined) {
      query = query.where({ maDanhMuc });
    }

    if (searchLevel) {
      query = query.where({ trinhDo: searchLevel });
    }

    const allCourses = await query.include('giangVien').all();

    const total = allCourses.length;
    const totalPages = Math.ceil(total / limit);
    const startIndex = (page - 1) * limit;

    const items = allCourses
      .slice(startIndex, startIndex + limit)
      .map((course) => ({
        id: course.maKhoaHoc,
        title: course.tenKhoaHoc,
        trinhDo: course.trinhDo,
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
      totalPages,
    };
  }

  async findAllForAdmin(page = 1, limit = 12) {
    const allCourses =
      await this.prisma.db.orm.public.KhoaHoc.include('giangVien').all();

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
        status: course.trangThai,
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
      totalPages,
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

    const giaGoc = dto.giaGoc ?? 0;

    if (dto.giaKhuyenMai !== undefined && dto.giaKhuyenMai > giaGoc) {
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
      trangThai: 'DaDuyet' as const,
      ngayXuatBan: new Date(),
      lyDoTuChoi: null,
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

  // Xóa khóa học
  async remove(id: number, maGiangVien: number) {
    return this.prisma.db.transaction(async (tx) => {
      const course = await tx.orm.public.KhoaHoc.where({
        maKhoaHoc: id,
      })
        .forUpdate()
        .first();

      if (!course) {
        throw new NotFoundException('Không tìm thấy khóa học');
      }

      if (course.maGiangVien !== maGiangVien) {
        throw new ForbiddenException('Bạn không có quyền xóa khóa học này');
      }

      if (course.trangThai === 'NgungBan') {
        throw new BadRequestException('Khóa học đã ngừng bán');
      }

      // Kiểm tra lịch sử đăng ký
      const enrollment = await tx.orm.public.DangKyKhoaHoc.where({
        maKhoaHoc: id,
      }).first();

      // Kiểm tra lịch sử đơn hàng
      const orderDetail = await tx.orm.public.ChiTietDonHang.where({
        maKhoaHoc: id,
      }).first();

      // Kiểm tra đánh giá
      const review = await tx.orm.public.DanhGia.where({
        maKhoaHoc: id,
      }).first();

      // Kiểm tra chứng chỉ
      const certificate = await tx.orm.public.ChungChi.where({
        maKhoaHoc: id,
      }).first();

      // Lấy danh sách chương học
      const sections = await tx.orm.public.ChuongHoc.where({
        maKhoaHoc: id,
      }).all();

      // Kiểm tra tiến độ học tập
      let hasProgress = false;

      for (const section of sections) {
        const lessons = await tx.orm.public.BaiHoc.where({
          maChuongHoc: section.maChuongHoc,
        }).all();

        for (const lesson of lessons) {
          const progress = await tx.orm.public.TienDoBaiHoc.where({
            maBaiHoc: lesson.maBaiHoc,
          }).first();

          if (progress) {
            hasProgress = true;
            break;
          }
        }

        if (hasProgress) break;
      }

      // Nếu có lịch sử thì chỉ ngừng bán
      if (enrollment || orderDetail || review || certificate || hasProgress) {
        await tx.orm.public.KhoaHoc.where({
          maKhoaHoc: id,
        }).update({
          trangThai: 'NgungBan',
        });

        return {
          message: 'Khóa học đã được ngừng bán vì có dữ liệu lịch sử',
          trangThai: 'NgungBan',
        };
      }

      // Nếu chưa có lịch sử thì xóa vật lý

      // Xóa khỏi giỏ hàng
      await tx.orm.public.ChiTietGioHang.where({
        maKhoaHoc: id,
      }).delete();

      // Xóa bài học
      for (const section of sections) {
        await tx.orm.public.BaiHoc.where({
          maChuongHoc: section.maChuongHoc,
        }).delete();
      }

      // Xóa chương học
      await tx.orm.public.ChuongHoc.where({
        maKhoaHoc: id,
      }).delete();

      // Xóa khóa học
      await tx.orm.public.KhoaHoc.where({
        maKhoaHoc: id,
      }).delete();

      return {
        message: 'Xóa khóa học thành công',
      };
    });
  }
}
