import { CouponsService, type CouponRow } from './coupons.service';
import type { PrismaService } from '../prisma/prisma.service';

describe('CouponsService', () => {
  const service = new CouponsService({} as PrismaService);

  const baseCoupon: CouponRow = {
    maGiamGia: 1,
    maCode: 'SALE20',
    loaiGiamGia: 'PhanTram',
    giaTriGiam: '20.00',
    giamToiDa: '100000.00',
    donHangToiThieu: '200000.00',
    soLuongSuDung: 10,
    soLanDaSuDung: 2,
    ngayBatDau: new Date('2026-01-01T00:00:00Z'),
    ngayKetThuc: new Date('2027-01-01T00:00:00Z'),
    dangHoatDong: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const activeTime = new Date('2026-06-01T00:00:00Z');

  it('applies percentage discount and caps at giamToiDa', () => {
    const res = service.evaluateCoupon(baseCoupon, 1000000, activeTime);
    expect(res.hopLe).toBe(true);
    expect(res.soTienGiam).toBe(100000);
    expect(res.tongThanhToan).toBe(900000);
  });

  it('applies fixed amount discount capped at order total', () => {
    const fixedCoupon: CouponRow = {
      ...baseCoupon,
      loaiGiamGia: 'TienMat',
      giaTriGiam: '300000.00',
      giamToiDa: null,
      donHangToiThieu: '0.00',
    };
    const res = service.evaluateCoupon(fixedCoupon, 250000, activeTime);
    expect(res.hopLe).toBe(true);
    expect(res.soTienGiam).toBe(250000);
    expect(res.tongThanhToan).toBe(0);
  });

  it('rejects expired, inactive, exhausted, or below-minimum coupons', () => {
    expect(
      service.evaluateCoupon(
        { ...baseCoupon, dangHoatDong: false },
        500000,
        activeTime,
      ).hopLe,
    ).toBe(false);

    expect(
      service.evaluateCoupon(
        baseCoupon,
        500000,
        new Date('2028-01-01T00:00:00Z'),
      ).hopLe,
    ).toBe(false);

    expect(
      service.evaluateCoupon(
        { ...baseCoupon, soLanDaSuDung: 10 },
        500000,
        activeTime,
      ).hopLe,
    ).toBe(false);

    expect(service.evaluateCoupon(baseCoupon, 100000, activeTime).hopLe).toBe(
      false,
    );
  });
});
