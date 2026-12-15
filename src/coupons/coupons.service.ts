import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Scalars } from '@prisma/orm-postgres/family-contract/types';
import { PrismaService } from '../prisma/prisma.service';
import type { Models } from '../prisma/contract';
import { getPagination } from '../common/dto/pagination-query.dto';
import {
  roundMoney,
  toDecimalString,
  toNumber,
} from '../common/utils/money.util';
import type { CreateCouponDto } from './dto/create-coupon.dto';
import type { QueryCouponDto } from './dto/query-coupon.dto';
import type { UpdateCouponDto } from './dto/update-coupon.dto';
import type { ValidateCouponDto } from './dto/validate-coupon.dto';

export type CouponRow = Scalars<Models.public_MaGiamGia>;

/** Kết quả đánh giá mã giảm giá dùng chung cho Cart, Coupon Validate và Order Checkout. */
export interface CouponEvaluationResult {
  hopLe: boolean;
  lyDo?: string;
  soTienGiam: number;
  tongTienGoc: number;
  tongThanhToan: number;
  coupon: ReturnType<CouponsService['serializeCoupon']>;
}

/**
 * Service quản lý Mã giảm giá (Coupons - Thành viên 4, FR-22 đến FR-24).
 * Bao gồm logic kiểm tra điều kiện, tính số tiền được giảm và CRUD dành cho Admin.
 */
@Injectable()
export class CouponsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Chuyển bản ghi MaGiamGia từ Prisma sang object JSON với các trường tiền tệ dạng number. */
  serializeCoupon(coupon: CouponRow) {
    return {
      maGiamGia: coupon.maGiamGia,
      maCode: coupon.maCode,
      loaiGiamGia: coupon.loaiGiamGia,
      giaTriGiam: toNumber(coupon.giaTriGiam),
      giamToiDa: coupon.giamToiDa !== null ? toNumber(coupon.giamToiDa) : null,
      donHangToiThieu: toNumber(coupon.donHangToiThieu),
      soLuongSuDung: coupon.soLuongSuDung,
      soLanDaSuDung: coupon.soLanDaSuDung,
      ngayBatDau: coupon.ngayBatDau,
      ngayKetThuc: coupon.ngayKetThuc,
      dangHoatDong: coupon.dangHoatDong,
      createdAt: coupon.createdAt,
      updatedAt: coupon.updatedAt,
    };
  }

  /**
   * Đánh giá toàn bộ quy tắc nghiệp vụ của mã giảm giá (BR-15, BR-16):
   * - Đang hoạt động, nằm trong khoảng ngayBatDau..ngayKetThuc.
   * - Chưa vượt quá soLuongSuDung.
   * - Đạt giá trị đơn tối thiểu (donHangToiThieu).
   * - Tính soTienGiam theo PhanTram (có trần giamToiDa) hoặc TienMat, không âm và không vượt tongTienGoc.
   */
  evaluateCoupon(
    coupon: CouponRow,
    tongTienGocInput: number,
    now: Date = new Date(),
  ): CouponEvaluationResult {
    const tongTienGoc = Math.max(0, roundMoney(tongTienGocInput));
    const serialized = this.serializeCoupon(coupon);

    const fail = (lyDo: string): CouponEvaluationResult => ({
      hopLe: false,
      lyDo,
      soTienGiam: 0,
      tongTienGoc,
      tongThanhToan: tongTienGoc,
      coupon: serialized,
    });

    if (!coupon.dangHoatDong) {
      return fail('Mã giảm giá hiện đang bị vô hiệu hóa');
    }

    if (now < new Date(coupon.ngayBatDau)) {
      return fail('Mã giảm giá chưa đến thời gian áp dụng');
    }

    if (now > new Date(coupon.ngayKetThuc)) {
      return fail('Mã giảm giá đã hết hạn sử dụng');
    }

    if (
      coupon.soLuongSuDung !== null &&
      coupon.soLanDaSuDung >= coupon.soLuongSuDung
    ) {
      return fail('Mã giảm giá đã hết lượt sử dụng');
    }

    const donHangToiThieu = toNumber(coupon.donHangToiThieu);
    if (tongTienGoc < donHangToiThieu) {
      return fail(
        `Đơn hàng tối thiểu phải đạt ${donHangToiThieu.toLocaleString('vi-VN')} VNĐ để áp dụng mã này`,
      );
    }

    const giaTriGiam = toNumber(coupon.giaTriGiam);
    let soTienGiam = 0;

    if (coupon.loaiGiamGia === 'PhanTram') {
      soTienGiam = roundMoney((tongTienGoc * giaTriGiam) / 100);
      if (coupon.giamToiDa !== null) {
        soTienGiam = Math.min(soTienGiam, toNumber(coupon.giamToiDa));
      }
    } else {
      soTienGiam = roundMoney(giaTriGiam);
    }

    // Chặn tiền giảm không vượt quá tổng tiền gốc của đơn hàng.
    soTienGiam = Math.max(0, Math.min(soTienGiam, tongTienGoc));
    const tongThanhToan = roundMoney(tongTienGoc - soTienGiam);

    return {
      hopLe: true,
      soTienGiam,
      tongTienGoc,
      tongThanhToan,
      coupon: serialized,
    };
  }

  /** Tìm mã giảm giá theo maCode (thử khớp chính xác trước, sau đó thử dạng IN HOA). */
  async findByCode(maCode: string): Promise<CouponRow | null> {
    const trimmed = maCode.trim();
    if (!trimmed) {
      return null;
    }

    const exact = await this.prisma.db.orm.public.MaGiamGia.where({
      maCode: trimmed,
    }).first();
    if (exact) {
      return exact;
    }

    const upper = trimmed.toUpperCase();
    if (upper !== trimmed) {
      return this.prisma.db.orm.public.MaGiamGia.where({
        maCode: upper,
      }).first();
    }

    return null;
  }

  /**
   * Kiểm tra mã giảm giá cho học viên đang checkout (FR-23):
   * Tự lấy giá khóa học từ DB (theo maKhoaHocIds hoặc từ giỏ hàng) để tránh tin tưởng số tiền giả mạo từ Frontend.
   */
  async validateForUser(maNguoiDung: number, dto: ValidateCouponDto) {
    const coupon = await this.findByCode(dto.maCode);
    if (!coupon) {
      throw new NotFoundException('Mã giảm giá không tồn tại');
    }

    let tongTienGoc = 0;

    if (dto.maKhoaHocIds && dto.maKhoaHocIds.length > 0) {
      const uniqueIds = Array.from(new Set(dto.maKhoaHocIds));
      const courses = await this.prisma.db.orm.public.KhoaHoc.where((k) =>
        k.maKhoaHoc.in(uniqueIds),
      ).all();

      if (courses.length !== uniqueIds.length) {
        throw new BadRequestException('Một số khóa học không tồn tại');
      }

      for (const course of courses) {
        if (course.trangThai !== 'DaDuyet') {
          throw new BadRequestException(
            `Khóa học "${course.tenKhoaHoc}" hiện không mở bán`,
          );
        }
        tongTienGoc += toNumber(course.giaKhuyenMai ?? course.giaGoc);
      }
    } else {
      const cartItems = await this.prisma.db.orm.public.ChiTietGioHang.where({
        maNguoiDung,
      })
        .include('khoaHoc')
        .all();

      if (cartItems.length > 0) {
        for (const item of cartItems) {
          if (item.khoaHoc && item.khoaHoc.trangThai === 'DaDuyet') {
            tongTienGoc += toNumber(
              item.khoaHoc.giaKhuyenMai ?? item.khoaHoc.giaGoc,
            );
          }
        }
      } else if (dto.tongTien !== undefined) {
        tongTienGoc = toNumber(dto.tongTien);
      }
    }

    const evaluation = this.evaluateCoupon(coupon, tongTienGoc);
    if (!evaluation.hopLe) {
      throw new BadRequestException(evaluation.lyDo);
    }

    return evaluation;
  }

  /** Lấy danh sách mã giảm giá đang hoạt động, trong thời hạn và còn lượt sử dụng cho Frontend gợi ý. */
  async listAvailable() {
    const now = new Date();
    const coupons = await this.prisma.db.orm.public.MaGiamGia.where((m) =>
      m.dangHoatDong.eq(true),
    )
      .where((m) => m.ngayBatDau.lte(now))
      .where((m) => m.ngayKetThuc.gte(now))
      .orderBy((m) => m.ngayKetThuc.asc())
      .all();

    return coupons
      .filter(
        (c) => c.soLuongSuDung === null || c.soLanDaSuDung < c.soLuongSuDung,
      )
      .map((c) => this.serializeCoupon(c));
  }

  /** Admin xem danh sách tất cả mã giảm giá có tìm kiếm, lọc trạng thái và phân trang. */
  async findAllAdmin(query: QueryCouponDto) {
    const { page, limit, offset } = getPagination(query);

    let collection = this.prisma.db.orm.public.MaGiamGia;
    if (query.dangHoatDong !== undefined) {
      collection = collection.where({ dangHoatDong: query.dangHoatDong });
    }
    if (query.search) {
      const pattern = `%${query.search}%`;
      collection = collection.where((m) => m.maCode.ilike(pattern));
    }

    const [{ total }, rows] = await Promise.all([
      collection.aggregate((agg) => ({ total: agg.count() })),
      collection
        .orderBy((m) => m.maGiamGia.desc())
        .limit(limit)
        .offset(offset)
        .all(),
    ]);

    return {
      items: rows.map((r) => this.serializeCoupon(r)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /** Admin xem chi tiết một mã giảm giá theo ID. */
  async findOneAdmin(id: number) {
    const coupon = await this.prisma.db.orm.public.MaGiamGia.first({
      maGiamGia: id,
    });
    if (!coupon) {
      throw new NotFoundException('Không tìm thấy mã giảm giá');
    }
    return this.serializeCoupon(coupon);
  }

  /** Kiểm tra ràng buộc dữ liệu của coupon (giá trị giảm, phần trăm <= 100%, ngày kết thúc > ngày bắt đầu). */
  private validateCouponPayload(payload: {
    loaiGiamGia: 'PhanTram' | 'TienMat';
    giaTriGiam: number;
    giamToiDa?: number | null;
    ngayBatDau: Date;
    ngayKetThuc: Date;
  }) {
    if (payload.giaTriGiam <= 0) {
      throw new BadRequestException('Giá trị giảm phải lớn hơn 0');
    }
    if (payload.loaiGiamGia === 'PhanTram' && payload.giaTriGiam > 100) {
      throw new BadRequestException(
        'Giá trị giảm theo phần trăm không được vượt quá 100%',
      );
    }
    if (
      payload.giamToiDa !== undefined &&
      payload.giamToiDa !== null &&
      payload.giamToiDa < 0
    ) {
      throw new BadRequestException('Số tiền giảm tối đa không được âm');
    }
    if (payload.ngayKetThuc <= payload.ngayBatDau) {
      throw new BadRequestException('Ngày kết thúc phải sau ngày bắt đầu');
    }
  }

  /** Admin tạo mã giảm giá mới (FR-22). */
  async create(dto: CreateCouponDto) {
    const ngayBatDau = new Date(dto.ngayBatDau);
    const ngayKetThuc = new Date(dto.ngayKetThuc);

    this.validateCouponPayload({
      loaiGiamGia: dto.loaiGiamGia,
      giaTriGiam: dto.giaTriGiam,
      giamToiDa: dto.giamToiDa,
      ngayBatDau,
      ngayKetThuc,
    });

    const existing = await this.prisma.db.orm.public.MaGiamGia.where({
      maCode: dto.maCode,
    }).first();
    if (existing) {
      throw new ConflictException(`Mã giảm giá "${dto.maCode}" đã tồn tại`);
    }

    const created = await this.prisma.db.orm.public.MaGiamGia.create({
      maCode: dto.maCode,
      loaiGiamGia: dto.loaiGiamGia,
      giaTriGiam: toDecimalString(dto.giaTriGiam),
      giamToiDa:
        dto.giamToiDa !== undefined && dto.giamToiDa !== null
          ? toDecimalString(dto.giamToiDa)
          : null,
      donHangToiThieu: toDecimalString(dto.donHangToiThieu ?? 0),
      soLuongSuDung: dto.soLuongSuDung ?? null,
      ngayBatDau,
      ngayKetThuc,
      dangHoatDong: dto.dangHoatDong ?? true,
    });

    return this.serializeCoupon(created);
  }

  /** Admin cập nhật thông tin hoặc bật/tắt mã giảm giá. */
  async update(id: number, dto: UpdateCouponDto) {
    const existing = await this.prisma.db.orm.public.MaGiamGia.first({
      maGiamGia: id,
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy mã giảm giá');
    }

    const loaiGiamGia = dto.loaiGiamGia ?? existing.loaiGiamGia;
    const giaTriGiam = dto.giaTriGiam ?? toNumber(existing.giaTriGiam);
    const giamToiDa =
      dto.giamToiDa !== undefined
        ? dto.giamToiDa
        : existing.giamToiDa !== null
          ? toNumber(existing.giamToiDa)
          : null;
    const ngayBatDau = dto.ngayBatDau
      ? new Date(dto.ngayBatDau)
      : existing.ngayBatDau;
    const ngayKetThuc = dto.ngayKetThuc
      ? new Date(dto.ngayKetThuc)
      : existing.ngayKetThuc;

    this.validateCouponPayload({
      loaiGiamGia,
      giaTriGiam,
      giamToiDa,
      ngayBatDau,
      ngayKetThuc,
    });

    // Không cho hạ giới hạn sử dụng xuống thấp hơn số lượt đã dùng thực tế.
    if (
      dto.soLuongSuDung !== undefined &&
      dto.soLuongSuDung !== null &&
      dto.soLuongSuDung < existing.soLanDaSuDung
    ) {
      throw new BadRequestException(
        `Số lượng sử dụng tối đa không thể nhỏ hơn số lần đã sử dụng (${existing.soLanDaSuDung})`,
      );
    }

    if (dto.maCode && dto.maCode !== existing.maCode) {
      const dup = await this.prisma.db.orm.public.MaGiamGia.where({
        maCode: dto.maCode,
      }).first();
      if (dup) {
        throw new ConflictException(`Mã giảm giá "${dto.maCode}" đã tồn tại`);
      }
    }

    const updated = await this.prisma.db.orm.public.MaGiamGia.where({
      maGiamGia: id,
    }).update({
      ...(dto.maCode !== undefined ? { maCode: dto.maCode } : {}),
      ...(dto.loaiGiamGia !== undefined
        ? { loaiGiamGia: dto.loaiGiamGia }
        : {}),
      ...(dto.giaTriGiam !== undefined
        ? { giaTriGiam: toDecimalString(dto.giaTriGiam) }
        : {}),
      ...(dto.giamToiDa !== undefined
        ? {
            giamToiDa:
              dto.giamToiDa !== null ? toDecimalString(dto.giamToiDa) : null,
          }
        : {}),
      ...(dto.donHangToiThieu !== undefined
        ? { donHangToiThieu: toDecimalString(dto.donHangToiThieu) }
        : {}),
      ...(dto.soLuongSuDung !== undefined
        ? { soLuongSuDung: dto.soLuongSuDung }
        : {}),
      ...(dto.ngayBatDau !== undefined ? { ngayBatDau } : {}),
      ...(dto.ngayKetThuc !== undefined ? { ngayKetThuc } : {}),
      ...(dto.dangHoatDong !== undefined
        ? { dangHoatDong: dto.dangHoatDong }
        : {}),
    });

    if (!updated) {
      throw new NotFoundException('Không tìm thấy mã giảm giá');
    }

    return this.serializeCoupon(updated);
  }

  /**
   * Admin xóa mã giảm giá. Nếu mã đã từng được dùng trong DonHang hoặc LichSuSuDungMa
   * thì chặn xóa để bảo toàn lịch sử tài chính và yêu cầu vô hiệu hóa thay thế.
   */
  async remove(id: number) {
    const existing = await this.prisma.db.orm.public.MaGiamGia.first({
      maGiamGia: id,
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy mã giảm giá');
    }

    const [usedInOrder, usedInHistory] = await Promise.all([
      this.prisma.db.orm.public.DonHang.where({ maGiamGia: id }).first(),
      this.prisma.db.orm.public.LichSuSuDungMa.where({ maGiamGia: id }).first(),
    ]);

    if (usedInOrder || usedInHistory) {
      throw new ConflictException(
        'Mã giảm giá đã phát sinh giao dịch, không thể xóa. Vui lòng tắt trạng thái hoạt động (dangHoatDong = false).',
      );
    }

    await this.prisma.db.orm.public.MaGiamGia.where({
      maGiamGia: id,
    }).delete();

    return {
      deleted: true,
      maGiamGia: id,
    };
  }
}
