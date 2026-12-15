/**
 * Bộ hàm tiện ích xử lý tiền tệ cho các module tài chính của Thành viên 4
 * (Giỏ hàng, Mã giảm giá, Đơn hàng, Thanh toán VNPay, Hoàn tiền, Hoa hồng).
 */

/** Làm tròn số tiền đến 2 chữ số thập phân để tránh sai số dấu phẩy động JS. */
export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Chuyển giá trị Decimal (string từ Postgres) hoặc number về kiểu number an toàn để tính toán. */
export function toNumber(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === '') {
    return 0;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Định dạng số tiền thành chuỗi có 2 số lẻ (ví dụ "500000.00") để lưu vào cột Decimal của Prisma 8 Postgres. */
export function toDecimalString(value: number): string {
  return roundMoney(value).toFixed(2);
}

/**
 * Phân bổ tổng số tiền giảm giá của đơn hàng (coupon) về từng khóa học trong ChiTietDonHang theo tỷ lệ giá.
 * Đảm bảo: tổng(soTienGiam từng item) === totalDiscount và mỗi item đều có thanhTien = giaGoc - soTienGiam >= 0
 * nhằm thỏa mãn ràng buộc CHECK của bảng DonHang và ChiTietDonHang trong database.
 */
export function allocateDiscount(
  itemPrices: readonly number[],
  totalDiscount: number,
): number[] {
  if (itemPrices.length === 0) {
    return [];
  }

  // Không cho phép tổng tiền giảm vượt quá tổng giá trị các khóa học trong đơn.
  const cappedTotalDiscount = Math.max(
    0,
    Math.min(
      roundMoney(totalDiscount),
      roundMoney(itemPrices.reduce((acc, p) => acc + p, 0)),
    ),
  );

  if (cappedTotalDiscount === 0) {
    return itemPrices.map(() => 0);
  }

  const totalBase = itemPrices.reduce((acc, p) => acc + p, 0);
  if (totalBase <= 0) {
    return itemPrices.map(() => 0);
  }

  const allocations = itemPrices.map(() => 0);
  let allocated = 0;

  // Chia tỷ lệ cho n - 1 khóa học đầu tiên.
  for (let i = 0; i < itemPrices.length - 1; i++) {
    const share = roundMoney((itemPrices[i] / totalBase) * cappedTotalDiscount);
    const bounded = Math.min(share, roundMoney(itemPrices[i]));
    allocations[i] = bounded;
    allocated = roundMoney(allocated + bounded);
  }

  // Phần dư còn lại dồn ngược từ khóa học cuối lên để tổng khớp tuyệt đối với cappedTotalDiscount.
  let remaining = roundMoney(cappedTotalDiscount - allocated);
  for (let i = itemPrices.length - 1; i >= 0 && remaining > 0; i--) {
    const capacity = roundMoney(itemPrices[i] - allocations[i]);
    const add = Math.min(remaining, Math.max(0, capacity));
    allocations[i] = roundMoney(allocations[i] + add);
    remaining = roundMoney(remaining - add);
  }

  return allocations;
}
