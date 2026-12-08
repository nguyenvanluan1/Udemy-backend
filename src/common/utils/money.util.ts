export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function toNumber(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === '') {
    return 0;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function toDecimalString(value: number): string {
  return roundMoney(value).toFixed(2);
}

/**
 * Proportionally allocates an order-level discount across items so that
 * sum(itemDiscounts) === totalDiscount and each item discount <= itemPrice.
 */
export function allocateDiscount(
  itemPrices: readonly number[],
  totalDiscount: number,
): number[] {
  if (itemPrices.length === 0) {
    return [];
  }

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

  for (let i = 0; i < itemPrices.length - 1; i++) {
    const share = roundMoney((itemPrices[i] / totalBase) * cappedTotalDiscount);
    const bounded = Math.min(share, roundMoney(itemPrices[i]));
    allocations[i] = bounded;
    allocated = roundMoney(allocated + bounded);
  }

  // Put remainder on the last item, adjusting backwards if capped by item price.
  let remaining = roundMoney(cappedTotalDiscount - allocated);
  for (let i = itemPrices.length - 1; i >= 0 && remaining > 0; i--) {
    const capacity = roundMoney(itemPrices[i] - allocations[i]);
    const add = Math.min(remaining, Math.max(0, capacity));
    allocations[i] = roundMoney(allocations[i] + add);
    remaining = roundMoney(remaining - add);
  }

  return allocations;
}
