import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CommissionService } from '../commission/commission.service';
import { getPagination } from '../common/dto/pagination-query.dto';
import { roundMoney, toNumber } from '../common/utils/money.util';
import type { QueryEarningsDto } from './dto/query-earnings.dto';

/** Tạo khóa thời gian YYYY-MM-DD / YYYY-MM / YYYY để gom nhóm biểu đồ doanh thu. */
function formatPeriodKey(date: Date, groupBy: 'day' | 'month' | 'year'): string {
  const iso = date.toISOString();
  if (groupBy === 'day') return iso.slice(0, 10);
  if (groupBy === 'year') return iso.slice(0, 4);
  return iso.slice(0, 7);
}

/**
 * Service thống kê Doanh thu & Hoa hồng cho Giảng viên (Instructor Earnings - Thành viên 4, FR-40, FR-49).
 * Tổng hợp từ bảng ThuNhapGiangVien kết hợp ChiTietDonHang, DonHang và KhoaHoc.
 */
@Injectable()
export class EarningsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly commissionService: CommissionService,
  ) {}

  /**
   * Trả về dashboard thu nhập của giảng viên:
   * - tongQuan: tổng doanh thu gốc, hoa hồng nền tảng, thu nhập thực nhận, số lượt bán, số lượt điều chỉnh hoàn tiền.
   * - theoThoiGian: chuỗi thời gian để Frontend vẽ biểu đồ cột/đường.
   * - theoKhoaHoc: bảng xếp hạng doanh thu từng khóa học.
   * - giaoDich: danh sách chi tiết từng giao dịch phân trang.
   */
  async getInstructorEarnings(maGiangVien: number, query: QueryEarningsDto) {
    const { page, limit, offset } = getPagination(query);
    const groupBy = query.groupBy ?? 'month';

    let collection = this.prisma.db.orm.public.ThuNhapGiangVien.where({
      maGiangVien,
    });

    if (query.trangThai) {
      collection = collection.where({ trangThai: query.trangThai });
    }
    if (query.tuNgay) {
      collection = collection.where((t) =>
        t.ngayTao.gte(new Date(query.tuNgay!)),
      );
    }
    if (query.denNgay) {
      const endDate = new Date(query.denNgay);
      if (query.denNgay.length <= 10) {
        endDate.setUTCHours(23, 59, 59, 999);
      }
      collection = collection.where((t) => t.ngayTao.lte(endDate));
    }

    const rows = await collection
      .include('chiTietDonHang', (ct) =>
        ct.include('khoaHoc').include('donHang'),
      )
      .orderBy((t) => t.ngayTao.desc())
      .all();

    const filteredRows = query.maKhoaHoc
      ? rows.filter(
          (r) => r.chiTietDonHang?.maKhoaHoc === Number(query.maKhoaHoc),
        )
      : rows;

    let tongDoanhThuGoc = 0;
    let tongHoaHongNenTang = 0;
    let tongThuNhapThucNhan = 0;
    let soLuotBan = 0;
    let soLuotHoanTienDieuChinh = 0;

    const timeMap = new Map<
      string,
      {
        thoiGian: string;
        soLuotBan: number;
        doanhThuGoc: number;
        tienHoaHong: number;
        thuNhapThucNhan: number;
      }
    >();

    const courseMap = new Map<
      number,
      {
        maKhoaHoc: number;
        tenKhoaHoc: string;
        anhBia: string | null;
        soLuotBan: number;
        doanhThuGoc: number;
        tienHoaHong: number;
        thuNhapThucNhan: number;
      }
    >();

    // Chỉ cộng các khoản ở trạng thái DaGhiNhan vào tổng thu nhập thực tế; các khoản DaDieuChinh đếm riêng.
    for (const row of filteredRows) {
      const doanhThuGoc = toNumber(row.doanhThuGoc);
      const tienHoaHong = toNumber(row.tienHoaHong);
      const thuNhapThucNhan = toNumber(row.thuNhapThucNhan);

      if (row.trangThai === 'DaGhiNhan') {
        soLuotBan += 1;
        tongDoanhThuGoc = roundMoney(tongDoanhThuGoc + doanhThuGoc);
        tongHoaHongNenTang = roundMoney(tongHoaHongNenTang + tienHoaHong);
        tongThuNhapThucNhan = roundMoney(tongThuNhapThucNhan + thuNhapThucNhan);

        const periodKey = formatPeriodKey(new Date(row.ngayTao), groupBy);
        const existingPeriod = timeMap.get(periodKey) ?? {
          thoiGian: periodKey,
          soLuotBan: 0,
          doanhThuGoc: 0,
          tienHoaHong: 0,
          thuNhapThucNhan: 0,
        };
        existingPeriod.soLuotBan += 1;
        existingPeriod.doanhThuGoc = roundMoney(
          existingPeriod.doanhThuGoc + doanhThuGoc,
        );
        existingPeriod.tienHoaHong = roundMoney(
          existingPeriod.tienHoaHong + tienHoaHong,
        );
        existingPeriod.thuNhapThucNhan = roundMoney(
          existingPeriod.thuNhapThucNhan + thuNhapThucNhan,
        );
        timeMap.set(periodKey, existingPeriod);

        const ct = row.chiTietDonHang;
        if (ct) {
          const courseEntry = courseMap.get(ct.maKhoaHoc) ?? {
            maKhoaHoc: ct.maKhoaHoc,
            tenKhoaHoc:
              ct.khoaHoc?.tenKhoaHoc ?? ct.tenKhoaHocTaiThoiDiemMua,
            anhBia: ct.khoaHoc?.anhBia ?? null,
            soLuotBan: 0,
            doanhThuGoc: 0,
            tienHoaHong: 0,
            thuNhapThucNhan: 0,
          };
          courseEntry.soLuotBan += 1;
          courseEntry.doanhThuGoc = roundMoney(
            courseEntry.doanhThuGoc + doanhThuGoc,
          );
          courseEntry.tienHoaHong = roundMoney(
            courseEntry.tienHoaHong + tienHoaHong,
          );
          courseEntry.thuNhapThucNhan = roundMoney(
            courseEntry.thuNhapThucNhan + thuNhapThucNhan,
          );
          courseMap.set(ct.maKhoaHoc, courseEntry);
        }
      } else {
        soLuotHoanTienDieuChinh += 1;
      }
    }

    const total = filteredRows.length;
    const pagedRows = filteredRows.slice(offset, offset + limit).map((row) => ({
      maThuNhap: row.maThuNhap,
      maChiTietDonHang: row.maChiTietDonHang,
      maDonHang: row.chiTietDonHang?.maDonHang ?? null,
      maDonHangCode: row.chiTietDonHang?.donHang?.maDonHangCode ?? null,
      maKhoaHoc: row.chiTietDonHang?.maKhoaHoc ?? null,
      tenKhoaHoc:
        row.chiTietDonHang?.tenKhoaHocTaiThoiDiemMua ??
        row.chiTietDonHang?.khoaHoc?.tenKhoaHoc ??
        null,
      doanhThuGoc: toNumber(row.doanhThuGoc),
      tyLeHoaHong: toNumber(row.tyLeHoaHong),
      tienHoaHong: toNumber(row.tienHoaHong),
      thuNhapThucNhan: toNumber(row.thuNhapThucNhan),
      trangThai: row.trangThai,
      ngayTao: row.ngayTao,
    }));

    return {
      tongQuan: {
        maGiangVien,
        tongDoanhThuGoc,
        tongHoaHongNenTang,
        tongThuNhapThucNhan,
        soLuotBan,
        soLuotHoanTienDieuChinh,
        tyLeHoaHongHienTai: this.commissionService.getCommissionRate(),
      },
      theoThoiGian: Array.from(timeMap.values()).sort((a, b) =>
        a.thoiGian.localeCompare(b.thoiGian),
      ),
      theoKhoaHoc: Array.from(courseMap.values()).sort(
        (a, b) => b.thuNhapThucNhan - a.thuNhapThucNhan,
      ),
      giaoDich: {
        items: pagedRows,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
    };
  }
}
