import { describe, expect, it } from 'vitest';
import { calculateTotals, formatCurrency, type ItemsBlock, type TotalsBlock } from '../index.js';

const sampleItems: ItemsBlock[] = [
  {
    id: 'items_1',
    type: 'items',
    enabled: true,
    layout: 'two-line',
    showHeader: true,
    items: [
      { id: '1', name: 'Kopi', qty: 2, price: 25000, discount: 5000 }, // net 45000
      { id: '2', name: 'Croissant', qty: 1, price: 20000 }, // net 20000
    ],
  },
];

const baseTotals: TotalsBlock = {
  id: 'tot_1',
  type: 'totals',
  enabled: true,
  discount: 0,
  discountType: 'fixed',
  serviceChargeRate: 0,
  taxRate: 0,
  taxLabel: 'PPN',
  taxInclusive: false,
  serviceBeforeTax: true,
  roundingStep: 0,
  showSubtotal: true,
  paid: 100000,
  paymentLabel: 'Tunai',
  showChange: true,
};

describe('totals calculator & currency formatter', () => {
  it('applies item discounts, percent doc discount, serviceBeforeTax, tax, rounding, and change', () => {
    const res = calculateTotals(sampleItems, {
      ...baseTotals,
      discount: 10,
      discountType: 'percent',
      serviceChargeRate: 5,
      taxRate: 10,
      serviceBeforeTax: true,
      roundingStep: 500,
      paid: 80000,
    });
    expect(res.subtotal).toBe(65000);
    expect(res.itemDiscountTotal).toBe(5000);
    expect(res.docDiscount).toBe(6500);
    expect(res.afterDiscount).toBe(58500);
    expect(res.serviceCharge).toBe(2925);
    expect(res.taxBase).toBe(61425);
    expect(res.taxAmount).toBeCloseTo(6142.5, 2);
    expect(res.grandTotal).toBe(67500);
    expect(res.rounding).toBe(-68);
    expect(res.change).toBe(12500);
  });

  it('handles tax-inclusive pricing and serviceAfterTax properly', () => {
    const res = calculateTotals(sampleItems, {
      ...baseTotals,
      taxRate: 10,
      taxInclusive: true,
      serviceChargeRate: 5,
      serviceBeforeTax: false,
    });
    expect(res.taxBase).toBe(65000);
    expect(res.taxAmount).toBeCloseTo(65000 - 65000 / 1.1, 2);
    expect(res.serviceCharge).toBe(3250);
    expect(res.grandTotal).toBe(68250);
  });

  it('formats IDR and USD currency deterministically', () => {
    expect(
      formatCurrency(1250000, { symbol: 'Rp', locale: 'id-ID', decimals: 0, position: 'prefix' }),
    ).toBe('Rp 1.250.000');
    expect(
      formatCurrency(-5000, { symbol: 'Rp', locale: 'id-ID', decimals: 0, position: 'prefix' }),
    ).toBe('-Rp 5.000');
    expect(
      formatCurrency(19.5, { symbol: '$', locale: 'en-US', decimals: 2, position: 'prefix' }),
    ).toBe('$ 19.50');
  });
});
