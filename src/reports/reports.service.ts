import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CommissionService } from '../commission/commission.service';
import { roundMoney, toNumber } from '../common/utils/money.util';
import type { QueryRevenueReportDto } from './dto/reports.dto';

const PAID_ORDER_STATUSES = [
  'DaThanhToan',
  'HoanTienMotPhan',
  'DaHoanTien',
] as const;

function formatPeriodKey(
  date: Date,
  groupBy: 'day' | 'month' | 'year',
): string {
  const iso = date.toISOString();
  if (groupBy === 'day') return iso.slice(0, 10);
  if (groupBy === 'year') return iso.slice(0, 4);
  return iso.slice(0, 7);
}

/** Nếu người dùng chỉ truyền ngày dạng YYYY-MM-DD thì mở rộng đến hết 23:59:59.999 UTC của ngày đó. */
function parseEndDate(raw: string): Date {
  const endDate = new Date(raw);
  if (raw.length <= 10) {
    endDate.setUTCHours(23, 59, 59, 999);
  }
  return endDate;
}

/**
 * Service Báo cáo doanh thu & Thống kê giao dịch dành cho Admin (Admin Reports - Thành viên 4, FR-38, FR-39, FR-50).
 */
@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly commissionService: CommissionService,
  ) {}

  /**
   * Tổng hợp báo cáo doanh thu hệ thống cho Admin:
   * - tongQuan: tổng doanh thu gốc, tổng giảm giá, thực thu, tiền hoàn trả, doanh thu ròng, hoa hồng nền tảng và thu nhập giảng viên.
   * - doanhThuTheoThoiGian: nhóm theo ngày/tháng/năm.
   * - doanhThuTheoKhoaHoc: xếp hạng khóa học bán chạy theo doanh thu.
   * - doanhThuTheoGiangVien: thống kê doanh thu & thu nhập theo từng giảng viên.
   */
  async getRevenueReport(query: QueryRevenueReportDto) {
    const groupBy = query.groupBy ?? 'month';
    const startDate = query.tuNgay ? new Date(query.tuNgay) : undefined;
    const endDate = query.denNgay ? parseEndDate(query.denNgay) : undefined;

    let ordersQuery = this.prisma.db.orm.public.DonHang.where((d) =>
      d.trangThai.in([...PAID_ORDER_STATUSES]),
    );
    if (startDate) {
      ordersQuery = ordersQuery.where((d) => d.ngayTao.gte(startDate));
    }
    if (endDate) {
      ordersQuery = ordersQuery.where((d) => d.ngayTao.lte(endDate));
    }

    let refundsQuery = this.prisma.db.orm.public.YeuCauHoanTien.where({
      trangThai: 'ThanhCong',
    });
    if (startDate) {
      refundsQuery = refundsQuery.where((r) => r.ngayYeuCau.gte(startDate));
    }
    if (endDate) {
      refundsQuery = refundsQuery.where((r) => r.ngayYeuCau.lte(endDate));
    }

    let earningsQuery = this.prisma.db.orm.public.ThuNhapGiangVien.where({
      trangThai: 'DaGhiNhan',
    });
    if (startDate) {
      earningsQuery = earningsQuery.where((e) => e.ngayTao.gte(startDate));
    }
    if (endDate) {
      earningsQuery = earningsQuery.where((e) => e.ngayTao.lte(endDate));
    }

    const [orders, refunds, earnings] = await Promise.all([
      ordersQuery
        .include('chiTietDonHang', (ct) =>
          ct
            .include('khoaHoc', (k) =>
              k.select('maKhoaHoc', 'tenKhoaHoc', 'anhBia'),
            )
            .include('giangVien', (g) =>
              g.select('maNguoiDung', 'hoTen', 'email'),
            ),
        )
        .orderBy((d) => d.ngayTao.asc())
        .all(),
      refundsQuery.all(),
      earningsQuery.all(),
    ]);

    let tongDoanhThuDonHang = 0;
    let tongTienGiamGia = 0;
    let tongDoanhThuThucThu = 0;
    let soDonHangThanhCong = 0;
    let soDonHangDaHoanTien = 0;

    const timeMap = new Map<
      string,
      {
        thoiGian: string;
        soDonHang: number;
        doanhThuGoc: number;
        tienGiamGia: number;
        doanhThuThucThu: number;
      }
    >();

    const courseMap = new Map<
      number,
      {
        maKhoaHoc: number;
        tenKhoaHoc: string;
        anhBia: string | null;
        soLuotMua: number;
        doanhThuGoc: number;
        tienGiamGia: number;
        doanhThuThucThu: number;
      }
    >();

    const instructorMap = new Map<
      number,
      {
        maGiangVien: number;
        hoTen: string;
        email: string | null;
        soKhoaHocBanRa: number;
        doanhThuThucThu: number;
        hoaHongNenTang: number;
        thuNhapThucNhan: number;
      }
    >();

    const earningByDetailId = new Map(
      earnings.map((e) => [e.maChiTietDonHang, e]),
    );

    for (const order of orders) {
      const tongTienGoc = toNumber(order.tongTienGoc);
      const soTienGiam = toNumber(order.soTienGiam);
      const tongThanhToan = toNumber(order.tongThanhToan);

      tongDoanhThuDonHang = roundMoney(tongDoanhThuDonHang + tongTienGoc);
      tongTienGiamGia = roundMoney(tongTienGiamGia + soTienGiam);
      tongDoanhThuThucThu = roundMoney(tongDoanhThuThucThu + tongThanhToan);

      if (order.trangThai === 'DaThanhToan') {
        soDonHangThanhCong += 1;
      } else {
        soDonHangDaHoanTien += 1;
      }

      const periodKey = formatPeriodKey(new Date(order.ngayTao), groupBy);
      const periodEntry = timeMap.get(periodKey) ?? {
        thoiGian: periodKey,
        soDonHang: 0,
        doanhThuGoc: 0,
        tienGiamGia: 0,
        doanhThuThucThu: 0,
      };
      periodEntry.soDonHang += 1;
      periodEntry.doanhThuGoc = roundMoney(
        periodEntry.doanhThuGoc + tongTienGoc,
      );
      periodEntry.tienGiamGia = roundMoney(
        periodEntry.tienGiamGia + soTienGiam,
      );
      periodEntry.doanhThuThucThu = roundMoney(
        periodEntry.doanhThuThucThu + tongThanhToan,
      );
      timeMap.set(periodKey, periodEntry);

      for (const ct of order.chiTietDonHang) {
        const ctGiaGoc = toNumber(ct.giaGoc);
        const ctGiam = toNumber(ct.soTienGiam);
        const ctThanhTien = toNumber(ct.thanhTien);

        const courseEntry = courseMap.get(ct.maKhoaHoc) ?? {
          maKhoaHoc: ct.maKhoaHoc,
          tenKhoaHoc: ct.khoaHoc?.tenKhoaHoc ?? ct.tenKhoaHocTaiThoiDiemMua,
          anhBia: ct.khoaHoc?.anhBia ?? null,
          soLuotMua: 0,
          doanhThuGoc: 0,
          tienGiamGia: 0,
          doanhThuThucThu: 0,
        };
        courseEntry.soLuotMua += 1;
        courseEntry.doanhThuGoc = roundMoney(
          courseEntry.doanhThuGoc + ctGiaGoc,
        );
        courseEntry.tienGiamGia = roundMoney(courseEntry.tienGiamGia + ctGiam);
        courseEntry.doanhThuThucThu = roundMoney(
          courseEntry.doanhThuThucThu + ctThanhTien,
        );
        courseMap.set(ct.maKhoaHoc, courseEntry);

        const earning = earningByDetailId.get(ct.maChiTietDonHang);
        const instructorEntry = instructorMap.get(ct.maGiangVien) ?? {
          maGiangVien: ct.maGiangVien,
          hoTen: ct.giangVien?.hoTen ?? `Giảng viên #${ct.maGiangVien}`,
          email: ct.giangVien?.email ?? null,
          soKhoaHocBanRa: 0,
          doanhThuThucThu: 0,
          hoaHongNenTang: 0,
          thuNhapThucNhan: 0,
        };
        instructorEntry.soKhoaHocBanRa += 1;
        instructorEntry.doanhThuThucThu = roundMoney(
          instructorEntry.doanhThuThucThu + ctThanhTien,
        );
        if (earning) {
          instructorEntry.hoaHongNenTang = roundMoney(
            instructorEntry.hoaHongNenTang + toNumber(earning.tienHoaHong),
          );
          instructorEntry.thuNhapThucNhan = roundMoney(
            instructorEntry.thuNhapThucNhan + toNumber(earning.thuNhapThucNhan),
          );
        }
        instructorMap.set(ct.maGiangVien, instructorEntry);
      }
    }

    const tongTienHoanTra = roundMoney(
      refunds.reduce((sum, r) => sum + toNumber(r.soTienHoan), 0),
    );
    const hoaHongNenTang = roundMoney(
      earnings.reduce((sum, e) => sum + toNumber(e.tienHoaHong), 0),
    );
    const thuNhapGiangVien = roundMoney(
      earnings.reduce((sum, e) => sum + toNumber(e.thuNhapThucNhan), 0),
    );
    const doanhThuRong = roundMoney(
      Math.max(0, tongDoanhThuThucThu - tongTienHoanTra),
    );

    return {
      tongQuan: {
        tongDoanhThuDonHang,
        tongTienGiamGia,
        tongDoanhThuThucThu,
        tongTienHoanTra,
        doanhThuRong,
        hoaHongNenTang,
        thuNhapGiangVien,
        soDonHangThanhCong,
        soDonHangDaHoanTien,
        tongSoDonHangCoThanhToan: orders.length,
        tyLeHoaHongHienTai: this.commissionService.getCommissionRate(),
      },
      doanhThuTheoThoiGian: Array.from(timeMap.values()),
      doanhThuTheoKhoaHoc: Array.from(courseMap.values()).sort(
        (a, b) => b.doanhThuThucThu - a.doanhThuThucThu,
      ),
      doanhThuTheoGiangVien: Array.from(instructorMap.values()).sort(
        (a, b) => b.doanhThuThucThu - a.doanhThuThucThu,
      ),
    };
  }

  /** Thống kê số lượng và tổng tiền các giao dịch ThanhToan theo trạng thái và cổng thanh toán. */
  async getTransactionReport(query: QueryRevenueReportDto) {
    const startDate = query.tuNgay ? new Date(query.tuNgay) : undefined;
    const endDate = query.denNgay ? parseEndDate(query.denNgay) : undefined;

    let paymentsQuery = this.prisma.db.orm.public.ThanhToan;
    if (startDate) {
      paymentsQuery = paymentsQuery.where((p) => p.ngayTao.gte(startDate));
    }
    if (endDate) {
      paymentsQuery = paymentsQuery.where((p) => p.ngayTao.lte(endDate));
    }

    const payments = await paymentsQuery.all();

    const byStatus: Record<string, { soLuong: number; tongTien: number }> = {};
    const byGateway: Record<string, { soLuong: number; tongTien: number }> = {};

    for (const p of payments) {
      const amount = toNumber(p.soTien);

      const statusEntry = byStatus[p.trangThai] ?? { soLuong: 0, tongTien: 0 };
      statusEntry.soLuong += 1;
      statusEntry.tongTien = roundMoney(statusEntry.tongTien + amount);
      byStatus[p.trangThai] = statusEntry;

      const gatewayEntry = byGateway[p.congThanhToan] ?? {
        soLuong: 0,
        tongTien: 0,
      };
      gatewayEntry.soLuong += 1;
      gatewayEntry.tongTien = roundMoney(gatewayEntry.tongTien + amount);
      byGateway[p.congThanhToan] = gatewayEntry;
    }

    return {
      tongSoGiaoDich: payments.length,
      theoTrangThai: byStatus,
      theoCongThanhToan: byGateway,
    };
  }

  /**
   * Thống kê tổng quan số lượng người dùng theo từng vai trò (bổ sung cho Admin Dashboard - FR-50):
   * - tongNguoiDung: Tổng tất cả tài khoản hiện có trong bảng NguoiDung.
   * - tongHocVien: Số người dùng có vai trò Student / HocVien.
   * - tongGiangVien: Số người dùng có vai trò Instructor / GiangVien.
   * - tongAdmin: Số người dùng có vai trò Admin / QuanTri.
   */
  async getUserSummary() {
    // Bước 1: Lấy toàn bộ danh sách vai trò từ bảng VaiTro để dò đúng maVaiTro động
    // (tránh việc hardcode cứng ID = 1, 2, 3 vì mỗi DB seed có thể sinh ID khác nhau).
    const roles = await this.prisma.db.orm.public.VaiTro.all();

    // Hàm phụ trợ: tìm mã vai trò (maVaiTro) khớp với các tên tiếng Anh/Việt có thể có trong DB.
    const findRoleId = (keywords: string[]) =>
      roles.find((r: any) =>
        keywords.includes(
          String(r.tenVaiTro ?? '')
            .trim()
            .toLowerCase(),
        ),
      )?.maVaiTro;

    const studentRoleId = findRoleId(['student', 'hocvien', 'học viên']);
    const instructorRoleId = findRoleId([
      'instructor',
      'giangvien',
      'giảng viên',
    ]);
    const adminRoleId = findRoleId(['admin', 'quantri', 'quản trị']);

    // Hàm phụ trợ: đếm số lượng người dùng theo maVaiTro.
    // Nếu không tìm thấy vai trò tương ứng trong DB thì trả về 0 để không bị lỗi.
    const countByRole = async (maVaiTro?: number): Promise<number> => {
      if (!maVaiTro) return 0;
      const res = await this.prisma.db.orm.public.NguoiDung.where({
        maVaiTro,
      }).aggregate((agg) => ({ total: agg.count() }));
      return res.total;
    };

    // Bước 2: Chạy song song 4 truy vấn đếm bằng Promise.all để tối ưu tốc độ phản hồi API.
    const [{ total: tongNguoiDung }, tongHocVien, tongGiangVien, tongAdmin] =
      await Promise.all([
        this.prisma.db.orm.public.NguoiDung.aggregate((agg) => ({
          total: agg.count(),
        })),
        countByRole(studentRoleId),
        countByRole(instructorRoleId),
        countByRole(adminRoleId),
      ]);

    // Bước 3: Trả về kết quả gọn gàng cho Frontend hiển thị lên các thẻ thống kê.
    return {
      tongNguoiDung,
      tongHocVien,
      tongGiangVien,
      tongAdmin,
    };
  }
}
