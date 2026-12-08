import { BadRequestException, Injectable } from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { roundMoney } from '../common/utils/money.util';

export interface CommissionConfig {
  tyLeHoaHong: number;
  phanTramGiangVien: number;
  updatedAt: string;
}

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
      // Fall back to default rate if file is unreadable or corrupt.
    }
  }

  getCommissionRate(): number {
    return this.currentRate;
  }

  getCommissionConfig(): CommissionConfig {
    return {
      tyLeHoaHong: this.currentRate,
      phanTramGiangVien: roundMoney(100 - this.currentRate),
      updatedAt: this.updatedAt,
    };
  }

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
