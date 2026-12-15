import { BadRequestException, Injectable } from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { roundMoney } from '../common/utils/money.util';

export interface CommissionConfig {
  tyLeHoaHong: number;
  phanTramGiangVien: number;
  updatedAt: string;
}

/**
 * Service quản lý Cấu hình tỷ lệ hoa hồng nền tảng (Commission - Thành viên 4, FR-37, FR-38):
 * - Đọc tỷ lệ mặc định từ COMMISSION_RATE (mặc định 30% nền tảng / 70% giảng viên).
 * - Lưu cấu hình thay đổi xuống file data/commission-config.json để giữ nguyên sau khi restart server
 *   mà không cần thêm bảng ngoài 18 bảng của database.
 * - Cung cấp hàm calculateSplit() tính hoa hồng & thu nhập giảng viên đảm bảo tienHoaHong + thuNhapThucNhan === doanhThuGoc.
 */
@Injectable()
export class CommissionService {
  private readonly configPath = path.join(
    process.cwd(),
    'data',
    'commission-config.json',
  );

  private currentRate: number;
  private updatedAt: string;

  constructor() {
    const defaultRate = Number(process.env['COMMISSION_RATE'] ?? 30);
    this.currentRate =
      Number.isFinite(defaultRate) && defaultRate >= 0 && defaultRate <= 100
        ? roundMoney(defaultRate)
        : 30;
    this.updatedAt = new Date().toISOString();
    this.loadFromDisk();
  }

  /** Tải cấu hình hoa hồng đã lưu trước đó từ ổ đĩa (nếu có). */
  private loadFromDisk() {
    try {
      if (fs.existsSync(this.configPath)) {
        const raw = fs.readFileSync(this.configPath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<CommissionConfig>;
        if (
          typeof parsed.tyLeHoaHong === 'number' &&
          parsed.tyLeHoaHong >= 0 &&
          parsed.tyLeHoaHong <= 100
        ) {
          this.currentRate = roundMoney(parsed.tyLeHoaHong);
          if (typeof parsed.updatedAt === 'string') {
            this.updatedAt = parsed.updatedAt;
          }
        }
      }
    } catch {
      // Nếu file cấu hình hỏng hoặc chưa đọc được thì giữ nguyên tỷ lệ mặc định.
    }
  }

  /** Lấy tỷ lệ hoa hồng hiện tại của nền tảng (%). */
  getCommissionRate(): number {
    return this.currentRate;
  }

  /** Trả về cấu hình đầy đủ gồm % nền tảng, % giảng viên thực nhận và thời điểm cập nhật. */
  getCommissionConfig(): CommissionConfig {
    return {
      tyLeHoaHong: this.currentRate,
      phanTramGiangVien: roundMoney(100 - this.currentRate),
      updatedAt: this.updatedAt,
    };
  }

  /** Admin cập nhật tỷ lệ hoa hồng nền tảng (0 - 100%) và lưu ra file cấu hình. */
  updateCommissionRate(tyLeHoaHong: number): CommissionConfig {
    if (!Number.isFinite(tyLeHoaHong) || tyLeHoaHong < 0 || tyLeHoaHong > 100) {
      throw new BadRequestException(
        'Tỷ lệ hoa hồng phải nằm trong khoảng từ 0 đến 100%',
      );
    }

    this.currentRate = roundMoney(tyLeHoaHong);
    this.updatedAt = new Date().toISOString();

    const payload = this.getCommissionConfig();
    const dir = path.dirname(this.configPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(this.configPath, JSON.stringify(payload, null, 2), 'utf8');

    return payload;
  }

  /**
   * Tính phân chia doanh thu cho một mục đơn hàng:
   * - tienHoaHong = doanhThuGoc * tyLeHoaHong / 100
   * - thuNhapThucNhan = doanhThuGoc - tienHoaHong (đảm bảo tổng 2 khoản khớp tuyệt đối với doanhThuGoc).
   */
  calculateSplit(doanhThuGocInput: number, tyLeHoaHongInput?: number) {
    const doanhThuGoc = Math.max(0, roundMoney(doanhThuGocInput));
    const tyLeHoaHong =
      tyLeHoaHongInput !== undefined
        ? roundMoney(tyLeHoaHongInput)
        : this.currentRate;

    const tienHoaHong = roundMoney((doanhThuGoc * tyLeHoaHong) / 100);
    const thuNhapThucNhan = roundMoney(doanhThuGoc - tienHoaHong);

    return {
      doanhThuGoc,
      tyLeHoaHong,
      tienHoaHong,
      thuNhapThucNhan,
    };
  }
}
