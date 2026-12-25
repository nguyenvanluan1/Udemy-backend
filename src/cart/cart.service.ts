import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CouponsService } from '../coupons/coupons.service';
import { roundMoney, toNumber } from '../common/utils/money.util';

/**
 * Service quản lý Giỏ hàng (Cart - Thành viên 4, FR-18 đến FR-21).
 * Chịu trách nhiệm xem giỏ hàng, thêm/xóa khóa học, tính tổng tiền theo giá DB
 * và kiểm tra điều kiện hợp lệ trước khi học viên tiến hành thanh toán.
 */
@Injectable()
export class CartService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly couponsService: CouponsService,
  ) {}

  /**
   * Lấy toàn bộ giỏ hàng hiện tại của học viên, kèm thông tin khóa học/giảng viên/danh mục
   * và tính toán tổng tiền gốc, tổng tiền sau khuyến mãi khóa học và tiền giảm nếu truyền maCode.
   */
  async getCart(maNguoiDung: number, maCode?: string) {
    const rawItems = await this.prisma.db.orm.public.ChiTietGioHang.where({
      maNguoiDung,
    })
      .include('khoaHoc', (kh) =>
        kh
          .include('giangVien', (gv) =>
            gv.select('maNguoiDung', 'hoTen', 'anhDaiDien'),
          )
          .include('danhMuc', (dm) =>
            dm.select('maDanhMuc', 'tenDanhMuc', 'duongDan'),
          ),
      )
      .orderBy((c) => c.ngayThem.desc())
      .all();

    // Chuẩn hóa dữ liệu từng item trong giỏ và tính giá bán thực tế từ DB (ưu tiên giá khuyến mãi).
    const items = rawItems.map((row) => {
      const kh = row.khoaHoc;
      const giaGoc = toNumber(kh?.giaGoc);
      const giaKhuyenMai =
        kh?.giaKhuyenMai !== null && kh?.giaKhuyenMai !== undefined
          ? toNumber(kh.giaKhuyenMai)
          : null;
      const giaBanHienTai = giaKhuyenMai ?? giaGoc;

      return {
        maChiTietGioHang: row.maChiTietGioHang,
        maKhoaHoc: row.maKhoaHoc,
        ngayThem: row.ngayThem,
        khoaHoc: kh
          ? {
              maKhoaHoc: kh.maKhoaHoc,
              tenKhoaHoc: kh.tenKhoaHoc,
              duongDan: kh.duongDan,
              moTaNgan: kh.moTaNgan,
              anhBia: kh.anhBia,
              trinhDo: kh.trinhDo,
              trangThai: kh.trangThai,
              giaGoc,
              giaKhuyenMai,
              giaBanHienTai,
              giangVien: kh.giangVien ?? null,
              danhMuc: kh.danhMuc ?? null,
            }
          : null,
      };
    });

    const tongTienGoc = roundMoney(
      items.reduce((sum, i) => sum + (i.khoaHoc?.giaGoc ?? 0), 0),
    );
    const tongTienTamTinh = roundMoney(
      items.reduce((sum, i) => sum + (i.khoaHoc?.giaBanHienTai ?? 0), 0),
    );
    const giamGiaKhoaHoc = roundMoney(
      Math.max(0, tongTienGoc - tongTienTamTinh),
    );

    // Nếu người dùng truyền mã giảm giá thì đánh giá thử để hiển thị số tiền giảm dự kiến.
    let couponResult: ReturnType<CouponsService['evaluateCoupon']> | null =
      null;
    let soTienGiamCoupon = 0;

    if (maCode && maCode.trim()) {
      const coupon = await this.couponsService.findByCode(maCode);
      if (coupon) {
        couponResult = this.couponsService.evaluateCoupon(
          coupon,
          tongTienTamTinh,
        );
        if (couponResult.hopLe) {
          soTienGiamCoupon = couponResult.soTienGiam;
        }
      }
    }

    const tongThanhToan = roundMoney(
      Math.max(0, tongTienTamTinh - soTienGiamCoupon),
    );

    return {
      items,
      soLuong: items.length,
      quantity: items.length,
      tongTienGoc,
      tongTienTamTinh,
      giamGiaKhoaHoc,
      soTienGiamCoupon,
      tongThanhToan,
      coupon: couponResult,
    };
  }

  /**
   * Thêm một khóa học vào giỏ hàng (FR-18):
   * - Chỉ cho phép khóa học đã duyệt (DaDuyet).
   * - Chặn nếu học viên đã sở hữu khóa học (BR-08).
   * - Chặn thêm trùng khóa học đang nằm trong giỏ (BR-10).
   */
  async addItem(maNguoiDung: number, maKhoaHoc: number) {
    const course = await this.prisma.db.orm.public.KhoaHoc.first({
      maKhoaHoc,
    });
    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học');
    }
    if (course.trangThai !== 'DaDuyet') {
      throw new BadRequestException(
        'Chỉ có thể thêm khóa học đã xuất bản vào giỏ hàng',
      );
    }

    // Kiểm tra học viên đã mua/được cấp quyền học khóa này chưa.
    const enrollment = await this.prisma.db.orm.public.DangKyKhoaHoc.where({
      maNguoiDung,
      maKhoaHoc,
    }).first();
    if (
      enrollment &&
      (enrollment.trangThai === 'DangHoc' ||
        enrollment.trangThai === 'HoanThanh')
    ) {
      throw new ConflictException('Bạn đã sở hữu khóa học này');
    }

    // Kiểm tra khóa học đã tồn tại trong giỏ hàng của người dùng chưa.
    const existingCartItem =
      await this.prisma.db.orm.public.ChiTietGioHang.where({
        maNguoiDung,
        maKhoaHoc,
      }).first();
    if (existingCartItem) {
      throw new ConflictException('Khóa học đã có trong giỏ hàng');
    }

    const created = await this.prisma.db.orm.public.ChiTietGioHang.create({
      maNguoiDung,
      maKhoaHoc,
    });

    const cart = await this.getCart(maNguoiDung);
    return {
      message: 'Đã thêm khóa học vào giỏ hàng',
      maChiTietGioHang: created.maChiTietGioHang,
      ...cart,
    };
  }

  /**
   * Xóa một mục khỏi giỏ hàng theo maChiTietGioHang (hoặc fallback theo maKhoaHoc nếu Frontend truyền ID khóa học).
   */
  async removeItem(maNguoiDung: number, id: number) {
    let target = await this.prisma.db.orm.public.ChiTietGioHang.where({
      maChiTietGioHang: id,
      maNguoiDung,
    }).first();

    if (!target) {
      target = await this.prisma.db.orm.public.ChiTietGioHang.where({
        maKhoaHoc: id,
        maNguoiDung,
      }).first();
    }

    if (!target) {
      throw new NotFoundException('Không tìm thấy khóa học trong giỏ hàng');
    }

    await this.prisma.db.orm.public.ChiTietGioHang.where({
      maChiTietGioHang: target.maChiTietGioHang,
      maNguoiDung,
    }).delete();

    const cart = await this.getCart(maNguoiDung);
    return {
      message: 'Đã xóa khóa học khỏi giỏ hàng',
      ...cart,
    };
  }

  /** Xóa khóa học khỏi giỏ hàng theo đúng maKhoaHoc. */
  async removeByCourseId(maNguoiDung: number, maKhoaHoc: number) {
    const deleted = await this.prisma.db.orm.public.ChiTietGioHang.where({
      maNguoiDung,
      maKhoaHoc,
    }).delete();

    if (!deleted) {
      throw new NotFoundException('Khóa học không có trong giỏ hàng');
    }

    const cart = await this.getCart(maNguoiDung);
    return {
      message: 'Đã xóa khóa học khỏi giỏ hàng',
      ...cart,
    };
  }

  /** Xóa sạch toàn bộ khóa học trong giỏ hàng của học viên hiện tại. */
  async clearCart(maNguoiDung: number) {
    const deletedCount = await this.prisma.db.orm.public.ChiTietGioHang.where({
      maNguoiDung,
    }).deleteAndCount();

    return {
      message: 'Đã xóa toàn bộ giỏ hàng',
      deletedCount,
      items: [],
      soLuong: 0,
      tongTienGoc: 0,
      tongTienTamTinh: 0,
      giamGiaKhoaHoc: 0,
      soTienGiamCoupon: 0,
      tongThanhToan: 0,
      coupon: null,
    };
  }

  /**
   * Kiểm tra toàn bộ điều kiện trước khi checkout (FR-21):
   * giỏ không trống, khóa học vẫn đang mở bán, chưa sở hữu, và mã giảm giá (nếu có) còn hiệu lực.
   */
  async validateCart(maNguoiDung: number, maCode?: string) {
    const cart = await this.getCart(maNguoiDung, maCode);
    const lyDoKhongHopLe: string[] = [];

    if (cart.items.length === 0) {
      lyDoKhongHopLe.push('Giỏ hàng hiện đang trống');
    }

    const courseIds = cart.items.map((item) => item.maKhoaHoc);

    // Kiểm tra trạng thái mở bán mới nhất của từng khóa học trong giỏ.
    for (const item of cart.items) {
      if (!item.khoaHoc) {
        lyDoKhongHopLe.push(`Khóa học #${item.maKhoaHoc} không còn tồn tại`);
      } else if (item.khoaHoc.trangThai !== 'DaDuyet') {
        lyDoKhongHopLe.push(
          `Khóa học "${item.khoaHoc.tenKhoaHoc}" hiện không còn được mở bán`,
        );
      }
    }

    // Kiểm tra học viên chưa sở hữu bất kỳ khóa học nào trong giỏ.
    if (courseIds.length > 0) {
      const owned = await this.prisma.db.orm.public.DangKyKhoaHoc.where({
        maNguoiDung,
      })
        .where((d) => d.maKhoaHoc.in(courseIds))
        .all();

      const ownedSet = new Set(
        owned
          .filter(
            (e) => e.trangThai === 'DangHoc' || e.trangThai === 'HoanThanh',
          )
          .map((e) => e.maKhoaHoc),
      );

      for (const item of cart.items) {
        if (ownedSet.has(item.maKhoaHoc)) {
          lyDoKhongHopLe.push(
            `Bạn đã sở hữu khóa học "${item.khoaHoc?.tenKhoaHoc ?? item.maKhoaHoc}"`,
          );
        }
      }
    }

    // Nếu có truyền maCode thì kiểm tra tính hợp lệ của mã giảm giá.
    if (maCode && maCode.trim()) {
      if (!cart.coupon) {
        lyDoKhongHopLe.push('Mã giảm giá không tồn tại');
      } else if (!cart.coupon.hopLe) {
        lyDoKhongHopLe.push(cart.coupon.lyDo ?? 'Mã giảm giá không hợp lệ');
      }
    }

    return {
      hopLe: lyDoKhongHopLe.length === 0,
      lyDoKhongHopLe,
      ...cart,
    };
  }
}
