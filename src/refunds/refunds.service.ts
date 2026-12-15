import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { getPagination } from '../common/dto/pagination-query.dto';
import {
  roundMoney,
  toDecimalString,
  toNumber,
} from '../common/utils/money.util';
import type {
  CreateRefundDto,
  ProcessRefundDto,
  QueryRefundDto,
} from './dto/refund.dto';

const ACTIVE_REFUND_STATUSES = [
  'ChoDuyet',
  'DaChapNhan',
  'DangXuLy',
  'ThanhCong',
] as const;

/**
 * Service quản lý Yêu cầu hoàn tiền (Refunds - Thành viên 4, FR-34 đến FR-36):
 * - Học viên gửi yêu cầu hoàn tiền cho đơn đã thanh toán (DaThanhToan).
 * - Admin duyệt hoặc từ chối (từ chối bắt buộc có lý do ghiChuQuanTri).
 * - Khi chấp nhận hoàn tiền trong transaction: đồng bộ DonHang, ThanhToan, điều chỉnh ThuNhapGiangVien -> DaDieuChinh,
 *   và thu hồi quyền truy cập DangKyKhoaHoc -> DaThuHoi (không xóa TienDoBaiHoc theo quy tắc BR-19).
 */
@Injectable()
export class RefundsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Chuẩn hóa bản ghi YeuCauHoanTien (kèm thông tin đơn hàng & người yêu cầu) trả về Frontend. */
  private serializeRefund(refund: any) {
    return {
      maYeuCau: refund.maYeuCau,
      maDonHang: refund.maDonHang,
      maNguoiDung: refund.maNguoiDung,
      lyDo: refund.lyDo,
      trangThai: refund.trangThai,
      ghiChuQuanTri: refund.ghiChuQuanTri,
      soTienHoan:
        refund.soTienHoan !== null && refund.soTienHoan !== undefined
          ? toNumber(refund.soTienHoan)
          : null,
      ngayYeuCau: refund.ngayYeuCau,
      ngayXuLy: refund.ngayXuLy,
      ...(refund.nguoiDung
        ? {
            nguoiDung: {
              maNguoiDung: refund.nguoiDung.maNguoiDung,
              hoTen: refund.nguoiDung.hoTen,
              email: refund.nguoiDung.email,
            },
          }
        : {}),
      ...(refund.donHang
        ? {
            donHang: {
              maDonHang: refund.donHang.maDonHang,
              maDonHangCode: refund.donHang.maDonHangCode,
              tongTienGoc: toNumber(refund.donHang.tongTienGoc),
              soTienGiam: toNumber(refund.donHang.soTienGiam),
              tongThanhToan: toNumber(refund.donHang.tongThanhToan),
              trangThai: refund.donHang.trangThai,
              ngayTao: refund.donHang.ngayTao,
              ...(Array.isArray(refund.donHang.chiTietDonHang)
                ? {
                    chiTietDonHang: refund.donHang.chiTietDonHang.map(
                      (ct: any) => ({
                        maChiTietDonHang: ct.maChiTietDonHang,
                        maKhoaHoc: ct.maKhoaHoc,
                        tenKhoaHocTaiThoiDiemMua: ct.tenKhoaHocTaiThoiDiemMua,
                        thanhTien: toNumber(ct.thanhTien),
                      }),
                    ),
                  }
                : {}),
            },
          }
        : {}),
    };
  }

  /**
   * Học viên gửi yêu cầu hoàn tiền (FR-34):
   * - Chỉ chấp nhận đơn hàng thuộc người dùng đang ở trạng thái DaThanhToan và có số tiền > 0.
   * - Chặn gửi trùng nếu đơn hàng đang có yêu cầu hoàn tiền chưa kết thúc hoặc đã hoàn thành công.
   */
  async createRefundRequest(maNguoiDung: number, dto: CreateRefundDto) {
    const order = await this.prisma.db.orm.public.DonHang.first({
      maDonHang: dto.maDonHang,
    });

    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng');
    }

    if (order.maNguoiDung !== maNguoiDung) {
      throw new ForbiddenException(
        'Bạn không có quyền yêu cầu hoàn tiền cho đơn hàng này',
      );
    }

    if (order.trangThai !== 'DaThanhToan') {
      throw new BadRequestException(
        `Chỉ đơn hàng đã thanh toán mới được yêu cầu hoàn tiền (trạng thái hiện tại: ${order.trangThai})`,
      );
    }

    const orderAmount = roundMoney(toNumber(order.tongThanhToan));
    if (orderAmount <= 0) {
      throw new BadRequestException(
        'Đơn hàng 0 VNĐ không áp dụng yêu cầu hoàn tiền',
      );
    }

    const existingActive = await this.prisma.db.orm.public.YeuCauHoanTien.where(
      { maDonHang: dto.maDonHang },
    )
      .where((r) => r.trangThai.in([...ACTIVE_REFUND_STATUSES]))
      .first();

    if (existingActive) {
      throw new ConflictException(
        'Đơn hàng này đã có yêu cầu hoàn tiền đang được xử lý hoặc đã hoàn tiền',
      );
    }

    const created = await this.prisma.db.orm.public.YeuCauHoanTien.create({
      maDonHang: dto.maDonHang,
      maNguoiDung,
      lyDo: dto.lyDo,
      trangThai: 'ChoDuyet',
      soTienHoan: toDecimalString(orderAmount),
    });

    return this.serializeRefund(created);
  }

  /** Học viên xem danh sách các yêu cầu hoàn tiền của mình. */
  async findMyRefunds(maNguoiDung: number, query: QueryRefundDto) {
    const { page, limit, offset } = getPagination(query);

    let collection = this.prisma.db.orm.public.YeuCauHoanTien.where({
      maNguoiDung,
    });
    if (query.trangThai) {
      collection = collection.where({ trangThai: query.trangThai });
    }

    const [{ total }, rows] = await Promise.all([
      collection.aggregate((agg) => ({ total: agg.count() })),
      collection
        .include('donHang', (d) => d.include('chiTietDonHang'))
        .orderBy((r) => r.ngayYeuCau.desc())
        .limit(limit)
        .offset(offset)
        .all(),
    ]);

    return {
      items: rows.map((r) => this.serializeRefund(r)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /** Xem chi tiết một yêu cầu hoàn tiền (chủ yêu cầu hoặc Admin). */
  async findOneForUser(maNguoiDung: number, role: string, id: number) {
    const refund = await this.prisma.db.orm.public.YeuCauHoanTien.where({
      maYeuCau: id,
    })
      .include('donHang', (d) => d.include('chiTietDonHang'))
      .include('nguoiDung', (u) => u.select('maNguoiDung', 'hoTen', 'email'))
      .first();

    if (!refund) {
      throw new NotFoundException('Không tìm thấy yêu cầu hoàn tiền');
    }

    if (refund.maNguoiDung !== maNguoiDung && role !== 'Admin') {
      throw new ForbiddenException(
        'Bạn không có quyền xem yêu cầu hoàn tiền này',
      );
    }

    return this.serializeRefund(refund);
  }

  /** Admin xem toàn bộ danh sách yêu cầu hoàn tiền trên hệ thống (FR-35). */
  async findAllAdmin(query: QueryRefundDto) {
    const { page, limit, offset } = getPagination(query);

    let collection = this.prisma.db.orm.public.YeuCauHoanTien;
    if (query.trangThai) {
      collection = collection.where({ trangThai: query.trangThai });
    }

    const [{ total }, rows] = await Promise.all([
      collection.aggregate((agg) => ({ total: agg.count() })),
      collection
        .include('nguoiDung', (u) => u.select('maNguoiDung', 'hoTen', 'email'))
        .include('donHang', (d) => d.include('chiTietDonHang'))
        .orderBy((r) => r.ngayYeuCau.desc())
        .limit(limit)
        .offset(offset)
        .all(),
    ]);

    return {
      items: rows.map((r) => this.serializeRefund(r)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Admin xử lý duyệt hoặc từ chối yêu cầu hoàn tiền trong DB Transaction (FR-35, FR-36):
   * - Nếu từ chối: bắt buộc có ghiChuQuanTri, chuyển trạng thái TuChoi.
   * - Nếu chấp nhận:
   *   1. Chuyển YeuCauHoanTien -> ThanhCong.
   *   2. Chuyển DonHang & ThanhToan -> DaHoanTien (nếu hoàn đủ) hoặc HoanTienMotPhan (nếu hoàn một phần).
   *   3. Điều chỉnh ThuNhapGiangVien các khóa trong đơn -> DaDieuChinh.
   *   4. Thu hồi quyền học DangKyKhoaHoc -> DaThuHoi (trừ trường hợp học viên còn đơn hàng khác đang sở hữu khóa học đó),
   *      và giữ nguyên toàn bộ dữ liệu TienDoBaiHoc theo quy tắc BR-19.
   */
  async processRefund(maYeuCau: number, dto: ProcessRefundDto) {
    const action = dto.hanhDong ?? dto.trangThai;
    if (!action) {
      throw new BadRequestException(
        'Vui lòng cung cấp hanhDong (CHAP_NHAN | TU_CHOI) hoặc trangThai',
      );
    }

    const isReject = action === 'TU_CHOI' || action === 'TuChoi';
    const isApprove =
      action === 'CHAP_NHAN' ||
      action === 'DaChapNhan' ||
      action === 'ThanhCong';

    if (!isReject && !isApprove) {
      throw new BadRequestException('Hành động xử lý hoàn tiền không hợp lệ');
    }

    if (isReject && !dto.ghiChuQuanTri?.trim()) {
      throw new BadRequestException(
        'Vui lòng nhập lý do từ chối hoàn tiền (ghiChuQuanTri)',
      );
    }

    return this.prisma.db.transaction(async (tx) => {
      const refund = await tx.orm.public.YeuCauHoanTien.where({ maYeuCau })
        .forUpdate()
        .first();

      if (!refund) {
        throw new NotFoundException('Không tìm thấy yêu cầu hoàn tiền');
      }

      if (refund.trangThai !== 'ChoDuyet' && refund.trangThai !== 'DangXuLy') {
        throw new ConflictException(
          `Yêu cầu hoàn tiền đã được xử lý trước đó (trạng thái: ${refund.trangThai})`,
        );
      }

      const now = new Date();

      if (isReject) {
        const rejected = await tx.orm.public.YeuCauHoanTien.where({
          maYeuCau,
        }).update({
          trangThai: 'TuChoi',
          ghiChuQuanTri: dto.ghiChuQuanTri!.trim(),
          ngayXuLy: now,
        });

        return this.serializeRefund(rejected);
      }

      const order = await tx.orm.public.DonHang.where({
        maDonHang: refund.maDonHang,
      })
        .forUpdate()
        .first();

      if (!order) {
        throw new NotFoundException('Không tìm thấy đơn hàng liên quan');
      }

      if (order.trangThai !== 'DaThanhToan') {
        throw new ConflictException(
          `Đơn hàng đang ở trạng thái ${order.trangThai}, không thể hoàn tiền`,
        );
      }

      const maxRefund = roundMoney(toNumber(order.tongThanhToan));
      const requestedAmount =
        dto.soTienHoan !== undefined
          ? roundMoney(dto.soTienHoan)
          : refund.soTienHoan !== null
            ? roundMoney(toNumber(refund.soTienHoan))
            : maxRefund;

      if (requestedAmount <= 0 || requestedAmount > maxRefund) {
        throw new BadRequestException(
          `Số tiền hoàn phải lớn hơn 0 và không vượt quá ${maxRefund}`,
        );
      }

      const isFullRefund = requestedAmount >= maxRefund;
      const newOrderStatus = isFullRefund ? 'DaHoanTien' : 'HoanTienMotPhan';
      const newPaymentStatus = isFullRefund ? 'DaHoanTien' : 'HoanTienMotPhan';

      const updatedRefund = await tx.orm.public.YeuCauHoanTien.where({
        maYeuCau,
      }).update({
        trangThai: 'ThanhCong',
        soTienHoan: toDecimalString(requestedAmount),
        ghiChuQuanTri:
          dto.ghiChuQuanTri?.trim() ?? 'Đã chấp nhận và hoàn tiền thành công',
        ngayXuLy: now,
      });

      await tx.orm.public.DonHang.where({
        maDonHang: order.maDonHang,
      }).update({
        trangThai: newOrderStatus,
      });

      await tx.orm.public.ThanhToan.where({
        maDonHang: order.maDonHang,
        trangThai: 'ThanhCong',
      }).updateAndCount({
        trangThai: newPaymentStatus,
      });

      // Điều chỉnh trạng thái thu nhập giảng viên của các khóa học thuộc đơn đã hoàn tiền.
      const details = await tx.orm.public.ChiTietDonHang.where({
        maDonHang: order.maDonHang,
      }).all();

      const detailIds = details.map((d) => d.maChiTietDonHang);
      if (detailIds.length > 0) {
        await tx.orm.public.ThuNhapGiangVien.where((t) =>
          t.maChiTietDonHang.in(detailIds),
        ).updateAndCount({
          trangThai: 'DaDieuChinh',
        });
      }

      // Thu hồi quyền học (chỉ đổi trạng thái sang DaThuHoi, KHÔNG xóa TienDoBaiHoc per BR-19).
      const courseIds = details.map((d) => d.maKhoaHoc);
      if (courseIds.length > 0) {
        const otherPaidOrders = await tx.orm.public.DonHang.where({
          maNguoiDung: order.maNguoiDung,
          trangThai: 'DaThanhToan',
        })
          .where((d) => d.maDonHang.neq(order.maDonHang))
          .include('chiTietDonHang')
          .all();

        const protectedCourseIds = new Set<number>();
        for (const otherOrder of otherPaidOrders) {
          for (const ct of otherOrder.chiTietDonHang) {
            protectedCourseIds.add(ct.maKhoaHoc);
          }
        }

        const revokeCourseIds = courseIds.filter(
          (id) => !protectedCourseIds.has(id),
        );
        if (revokeCourseIds.length > 0) {
          await tx.orm.public.DangKyKhoaHoc.where({
            maNguoiDung: order.maNguoiDung,
          })
            .where((dk) => dk.maKhoaHoc.in(revokeCourseIds))
            .updateAndCount({
              trangThai: 'DaThuHoi',
            });
        }
      }

      return this.serializeRefund(updatedRefund);
    });
  }
}
