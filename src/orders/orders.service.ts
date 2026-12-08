import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CouponsService } from '../coupons/coupons.service';
import { CommissionService } from '../commission/commission.service';
import { getPagination } from '../common/dto/pagination-query.dto';
import {
  allocateDiscount,
  roundMoney,
  toDecimalString,
  toNumber,
} from '../common/utils/money.util';
import type { CreateOrderDto } from './dto/create-order.dto';
import type { QueryOrderDto } from './dto/query-order.dto';

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly couponsService: CouponsService,
    private readonly commissionService: CommissionService,
  ) {}

  private generateOrderCode(): string {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const datePart = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const randPart = randomBytes(3).toString('hex').toUpperCase();
    return `EDU${datePart}${randPart}`;
  }

  private serializeOrder(order: any) {
    return {
      maDonHang: order.maDonHang,
      maNguoiDung: order.maNguoiDung,
      maGiamGia: order.maGiamGia,
      maDonHangCode: order.maDonHangCode,
      tongTienGoc: toNumber(order.tongTienGoc),
      soTienGiam: toNumber(order.soTienGiam),
      tongThanhToan: toNumber(order.tongThanhToan),
      trangThai: order.trangThai,
      ngayTao: order.ngayTao,
      ...(order.nguoiDung
        ? {
            nguoiDung: {
              maNguoiDung: order.nguoiDung.maNguoiDung,
              hoTen: order.nguoiDung.hoTen,
              email: order.nguoiDung.email,
            },
          }
        : {}),
      ...(order.maGiamGiaRef
        ? { maGiamGiaInfo: this.couponsService.serializeCoupon(order.maGiamGiaRef) }
        : {}),
      ...(Array.isArray(order.chiTietDonHang)
        ? {
            chiTietDonHang: order.chiTietDonHang.map((ct: any) => ({
              maChiTietDonHang: ct.maChiTietDonHang,
              maDonHang: ct.maDonHang,
              maKhoaHoc: ct.maKhoaHoc,
              maGiangVien: ct.maGiangVien,
              tenKhoaHocTaiThoiDiemMua: ct.tenKhoaHocTaiThoiDiemMua,
              giaGoc: toNumber(ct.giaGoc),
              soTienGiam: toNumber(ct.soTienGiam),
              thanhTien: toNumber(ct.thanhTien),
              khoaHoc: ct.khoaHoc ?? null,
            })),
          }
        : {}),
      ...(Array.isArray(order.thanhToan)
        ? {
            thanhToan: order.thanhToan.map((tt: any) => ({
              maThanhToan: tt.maThanhToan,
              congThanhToan: tt.congThanhToan,
              maGiaoDich: tt.maGiaoDich,
              maThamChieuNhaCungCap: tt.maThamChieuNhaCungCap,
              soTien: toNumber(tt.soTien),
              donViTienTe: tt.donViTienTe,
              trangThai: tt.trangThai,
              ngayThanhToan: tt.ngayThanhToan,
              ngayTao: tt.ngayTao,
            })),
          }
        : {}),
      ...(Array.isArray(order.yeuCauHoanTien)
        ? {
            yeuCauHoanTien: order.yeuCauHoanTien.map((yc: any) => ({
              maYeuCau: yc.maYeuCau,
              lyDo: yc.lyDo,
              trangThai: yc.trangThai,
              ghiChuQuanTri: yc.ghiChuQuanTri,
              soTienHoan:
                yc.soTienHoan !== null ? toNumber(yc.soTienHoan) : null,
              ngayYeuCau: yc.ngayYeuCau,
              ngayXuLy: yc.ngayXuLy,
            })),
          }
        : {}),
    };
  }

  async createOrder(maNguoiDung: number, dto: CreateOrderDto) {
    return this.prisma.db.transaction(async (tx) => {
      let courseIds: number[];

      if (dto.maKhoaHocIds && dto.maKhoaHocIds.length > 0) {
        courseIds = Array.from(new Set(dto.maKhoaHocIds));
      } else {
        const cartItems = await tx.orm.public.ChiTietGioHang.where({
          maNguoiDung,
        }).all();
        courseIds = cartItems.map((c) => c.maKhoaHoc);
      }

      if (courseIds.length === 0) {
        throw new BadRequestException(
          'Giỏ hàng đang trống, vui lòng chọn khóa học trước khi đặt hàng',
        );
      }

      const courses = await tx.orm.public.KhoaHoc.where((k) =>
        k.maKhoaHoc.in(courseIds),
      ).all();

      if (courses.length !== courseIds.length) {
        const foundIds = new Set(courses.map((c) => c.maKhoaHoc));
        const missingIds = courseIds.filter((id) => !foundIds.has(id));
        throw new NotFoundException(
          `Không tìm thấy khóa học: ${missingIds.join(', ')}`,
        );
      }

      const courseById = new Map(courses.map((c) => [c.maKhoaHoc, c]));
      const orderedCourses = courseIds.map((id) => courseById.get(id)!);

      for (const course of orderedCourses) {
        if (course.trangThai !== 'DaDuyet') {
          throw new BadRequestException(
            `Khóa học "${course.tenKhoaHoc}" hiện không được phép mua`,
          );
        }
      }

      const existingEnrollments = await tx.orm.public.DangKyKhoaHoc.where({
        maNguoiDung,
      })
        .where((d) => d.maKhoaHoc.in(courseIds))
        .all();

      const ownedCourses = existingEnrollments.filter(
        (e) => e.trangThai === 'DangHoc' || e.trangThai === 'HoanThanh',
      );
      if (ownedCourses.length > 0) {
        const ownedNames = ownedCourses
          .map((e) => courseById.get(e.maKhoaHoc)?.tenKhoaHoc ?? e.maKhoaHoc)
          .join(', ');
        throw new ConflictException(
          `Bạn đã sở hữu khóa học: ${ownedNames}`,
        );
      }

      const itemPrices = orderedCourses.map((c) =>
        roundMoney(toNumber(c.giaKhuyenMai ?? c.giaGoc)),
      );
      const tongTienGoc = roundMoney(
        itemPrices.reduce((sum, p) => sum + p, 0),
      );

      let appliedCouponId: number | null = null;
      let lockedCoupon:
        | Awaited<ReturnType<typeof tx.orm.public.MaGiamGia.first>>
        | null = null;
      let soTienGiam = 0;

      if (dto.maCode && dto.maCode.trim()) {
        const codeTrimmed = dto.maCode.trim();
        lockedCoupon = await tx.orm.public.MaGiamGia.where({
          maCode: codeTrimmed,
        })
          .forUpdate()
          .first();

        if (!lockedCoupon && codeTrimmed.toUpperCase() !== codeTrimmed) {
          lockedCoupon = await tx.orm.public.MaGiamGia.where({
            maCode: codeTrimmed.toUpperCase(),
          })
            .forUpdate()
            .first();
        }

        if (!lockedCoupon) {
          throw new BadRequestException('Mã giảm giá không tồn tại');
        }

        const evalResult = this.couponsService.evaluateCoupon(
          lockedCoupon,
          tongTienGoc,
        );
        if (!evalResult.hopLe) {
          throw new BadRequestException(evalResult.lyDo);
        }

        appliedCouponId = lockedCoupon.maGiamGia;
        soTienGiam = evalResult.soTienGiam;
      }

      const tongThanhToan = roundMoney(tongTienGoc - soTienGiam);
      const itemDiscounts = allocateDiscount(itemPrices, soTienGiam);
      const isFreeOrder = tongThanhToan === 0;

      const createdOrder = await tx.orm.public.DonHang.create({
        maNguoiDung,
        maGiamGia: appliedCouponId,
        maDonHangCode: this.generateOrderCode(),
        tongTienGoc: toDecimalString(tongTienGoc),
        soTienGiam: toDecimalString(soTienGiam),
        tongThanhToan: toDecimalString(tongThanhToan),
        trangThai: isFreeOrder ? 'DaThanhToan' : 'ChoThanhToan',
      });

      const detailInputs = orderedCourses.map((course, idx) => {
        const giaGoc = itemPrices[idx];
        const itemDiscount = itemDiscounts[idx];
        const thanhTien = roundMoney(giaGoc - itemDiscount);
        return {
          maDonHang: createdOrder.maDonHang,
          maKhoaHoc: course.maKhoaHoc,
          maGiangVien: course.maGiangVien,
          tenKhoaHocTaiThoiDiemMua: course.tenKhoaHoc,
          giaGoc: toDecimalString(giaGoc),
          soTienGiam: toDecimalString(itemDiscount),
          thanhTien: toDecimalString(thanhTien),
        };
      });

      const createdDetails =
        await tx.orm.public.ChiTietDonHang.createAll(detailInputs);

      if (lockedCoupon && appliedCouponId !== null) {
        await tx.orm.public.LichSuSuDungMa.create({
          maGiamGia: appliedCouponId,
          maNguoiDung,
          maDonHang: createdOrder.maDonHang,
          soTienDuocGiam: toDecimalString(soTienGiam),
        });

        await tx.orm.public.MaGiamGia.where({
          maGiamGia: appliedCouponId,
        }).update({
          soLanDaSuDung: lockedCoupon.soLanDaSuDung + 1,
        });
      }

      if (isFreeOrder) {
        const commissionRate = this.commissionService.getCommissionRate();
        for (const detail of createdDetails) {
          const existingRevoked = existingEnrollments.find(
            (e) =>
              e.maKhoaHoc === detail.maKhoaHoc && e.trangThai === 'DaThuHoi',
          );
          if (existingRevoked) {
            await tx.orm.public.DangKyKhoaHoc.where({
              maDangKy: existingRevoked.maDangKy,
            }).update({
              trangThai: 'DangHoc',
              ngayDangKy: new Date(),
              ngayHoanThanh: null,
            });
          } else {
            await tx.orm.public.DangKyKhoaHoc.create({
              maNguoiDung,
              maKhoaHoc: detail.maKhoaHoc,
              trangThai: 'DangHoc',
            });
          }

          const split = this.commissionService.calculateSplit(
            toNumber(detail.thanhTien),
            commissionRate,
          );
          await tx.orm.public.ThuNhapGiangVien.create({
            maChiTietDonHang: detail.maChiTietDonHang,
            maGiangVien: detail.maGiangVien,
            doanhThuGoc: toDecimalString(split.doanhThuGoc),
            tyLeHoaHong: toDecimalString(split.tyLeHoaHong),
            tienHoaHong: toDecimalString(split.tienHoaHong),
            thuNhapThucNhan: toDecimalString(split.thuNhapThucNhan),
            trangThai: 'DaGhiNhan',
          });
        }
      }

      // Clear purchased courses from user's cart
      await tx.orm.public.ChiTietGioHang.where({ maNguoiDung })
        .where((c) => c.maKhoaHoc.in(courseIds))
        .deleteAndCount();

      return this.serializeOrder({
        ...createdOrder,
        chiTietDonHang: createdDetails,
        thanhToan: [],
      });
    });
  }

  async findMyOrders(maNguoiDung: number, query: QueryOrderDto) {
    const { page, limit, offset } = getPagination(query);

    let collection = this.prisma.db.orm.public.DonHang.where({
      maNguoiDung,
    });
    if (query.trangThai) {
      collection = collection.where({ trangThai: query.trangThai });
    }
    if (query.search) {
      const pattern = `%${query.search}%`;
      collection = collection.where((d) => d.maDonHangCode.ilike(pattern));
    }

    const [{ total }, orders] = await Promise.all([
      collection.aggregate((agg) => ({ total: agg.count() })),
      collection
        .include('chiTietDonHang', (ct) =>
          ct.include('khoaHoc', (k) =>
            k.select('maKhoaHoc', 'tenKhoaHoc', 'duongDan', 'anhBia'),
          ),
        )
        .include('thanhToan')
        .include('yeuCauHoanTien')
        .orderBy((d) => d.ngayTao.desc())
        .limit(limit)
        .offset(offset)
        .all(),
    ]);

    return {
      items: orders.map((o) => this.serializeOrder(o)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOneForUser(maNguoiDung: number, role: string, id: number) {
    const order = await this.prisma.db.orm.public.DonHang.where({
      maDonHang: id,
    })
      .include('chiTietDonHang', (ct) =>
        ct.include('khoaHoc', (k) =>
          k.select('maKhoaHoc', 'tenKhoaHoc', 'duongDan', 'anhBia'),
        ),
      )
      .include('thanhToan')
      .include('yeuCauHoanTien')
      .include('maGiamGiaRef')
      .first();

    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng');
    }

    if (order.maNguoiDung !== maNguoiDung && role !== 'Admin') {
      throw new ForbiddenException('Bạn không có quyền xem đơn hàng này');
    }

    return this.serializeOrder(order);
  }

  async findByCodeForUser(
    maNguoiDung: number,
    role: string,
    maDonHangCode: string,
  ) {
    const order = await this.prisma.db.orm.public.DonHang.where({
      maDonHangCode,
    })
      .include('chiTietDonHang', (ct) =>
        ct.include('khoaHoc', (k) =>
          k.select('maKhoaHoc', 'tenKhoaHoc', 'duongDan', 'anhBia'),
        ),
      )
      .include('thanhToan')
      .include('yeuCauHoanTien')
      .include('maGiamGiaRef')
      .first();

    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng');
    }

    if (order.maNguoiDung !== maNguoiDung && role !== 'Admin') {
      throw new ForbiddenException('Bạn không có quyền xem đơn hàng này');
    }

    return this.serializeOrder(order);
  }

  async cancelOrder(maNguoiDung: number, id: number) {
    return this.prisma.db.transaction(async (tx) => {
      const order = await tx.orm.public.DonHang.where({ maDonHang: id })
        .forUpdate()
        .first();

      if (!order) {
        throw new NotFoundException('Không tìm thấy đơn hàng');
      }
      if (order.maNguoiDung !== maNguoiDung) {
        throw new ForbiddenException('Bạn không có quyền hủy đơn hàng này');
      }
      if (order.trangThai !== 'ChoThanhToan') {
        throw new BadRequestException(
          `Không thể hủy đơn hàng ở trạng thái ${order.trangThai}`,
        );
      }

      const successfulPayment = await tx.orm.public.ThanhToan.where({
        maDonHang: id,
        trangThai: 'ThanhCong',
      }).first();
      if (successfulPayment) {
        throw new ConflictException(
          'Đơn hàng đã có giao dịch thanh toán thành công, không thể hủy',
        );
      }

      const updatedOrder = await tx.orm.public.DonHang.where({
        maDonHang: id,
      }).update({
        trangThai: 'DaHuy',
      });

      await tx.orm.public.ThanhToan.where({
        maDonHang: id,
        trangThai: 'ChoXuLy',
      }).updateAndCount({
        trangThai: 'DaHuy',
      });

      if (order.maGiamGia !== null) {
        const coupon = await tx.orm.public.MaGiamGia.where({
          maGiamGia: order.maGiamGia,
        })
          .forUpdate()
          .first();

        if (coupon && coupon.soLanDaSuDung > 0) {
          await tx.orm.public.MaGiamGia.where({
            maGiamGia: coupon.maGiamGia,
          }).update({
            soLanDaSuDung: coupon.soLanDaSuDung - 1,
          });
        }

        await tx.orm.public.LichSuSuDungMa.where({
          maDonHang: id,
        }).deleteAndCount();
      }

      return this.serializeOrder(updatedOrder ?? { ...order, trangThai: 'DaHuy' });
    });
  }

  async findAllAdmin(query: QueryOrderDto) {
    const { page, limit, offset } = getPagination(query);

    let collection = this.prisma.db.orm.public.DonHang;
    if (query.trangThai) {
      collection = collection.where({ trangThai: query.trangThai });
    }
    if (query.search) {
      const pattern = `%${query.search}%`;
      collection = collection.where((d) => d.maDonHangCode.ilike(pattern));
    }

    const [{ total }, orders] = await Promise.all([
      collection.aggregate((agg) => ({ total: agg.count() })),
      collection
        .include('nguoiDung', (u) =>
          u.select('maNguoiDung', 'hoTen', 'email'),
        )
        .include('chiTietDonHang')
        .include('thanhToan')
        .include('yeuCauHoanTien')
        .orderBy((d) => d.ngayTao.desc())
        .limit(limit)
        .offset(offset)
        .all(),
    ]);

    return {
      items: orders.map((o) => this.serializeOrder(o)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOneAdmin(id: number) {
    const order = await this.prisma.db.orm.public.DonHang.where({
      maDonHang: id,
    })
      .include('nguoiDung', (u) => u.select('maNguoiDung', 'hoTen', 'email'))
      .include('chiTietDonHang', (ct) =>
        ct.include('khoaHoc', (k) =>
          k.select('maKhoaHoc', 'tenKhoaHoc', 'duongDan', 'anhBia'),
        ),
      )
      .include('thanhToan')
      .include('yeuCauHoanTien')
      .include('maGiamGiaRef')
      .first();

    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng');
    }

    return this.serializeOrder(order);
  }
}
