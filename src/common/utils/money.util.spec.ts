import { allocateDiscount, roundMoney } from './money.util';

describe('money.util', () => {
  it('allocates discount proportionally and matches exact total discount', () => {
    const prices = [300000, 300000, 300000];
    const discounts = allocateDiscount(prices, 100000);
    const totalAllocated = roundMoney(discounts.reduce((a, b) => a + b, 0));

    expect(totalAllocated).toBe(100000);
    discounts.forEach((d, idx) => {
      expect(d).toBeGreaterThanOrEqual(0);
      expect(d).toBeLessThanOrEqual(prices[idx]);
    });
  });

  it('caps discount at total item prices', () => {
    const prices = [100000, 50000];
    const discounts = allocateDiscount(prices, 500000);

    expect(discounts).toEqual([100000, 50000]);
  });
});
