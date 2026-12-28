import type { CurrencyConfig, ItemsBlock, TotalsBlock } from '../schema/types.js';

export interface TotalsResult {
  subtotal: number;
  itemDiscountTotal: number;
  docDiscount: number;
  afterDiscount: number;
  serviceCharge: number;
  taxBase: number;
  taxAmount: number;
  preRoundTotal: number;
  rounding: number;
  grandTotal: number;
  paid: number;
  change: number;
}

export function formatCurrency(amount: number, currency: CurrencyConfig): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const isNegative = safeAmount < 0;
  const absVal = Math.abs(safeAmount);
  const roundedVal = currency.decimals === 0 ? Math.round(absVal) : absVal;

  let formattedNumber: string;
  try {
    formattedNumber = new Intl.NumberFormat(currency.locale || 'id-ID', {
      minimumFractionDigits: currency.decimals,
      maximumFractionDigits: currency.decimals,
    }).format(roundedVal);
  } catch {
    formattedNumber = roundedVal.toFixed(currency.decimals);
  }

  const body =
    currency.position === 'suffix'
      ? `${formattedNumber} ${currency.symbol}`.trim()
      : `${currency.symbol} ${formattedNumber}`.trim();

  return isNegative ? `-${body}` : body;
}

export function formatNumber(value: number, locale = 'id-ID', maxDecimals = 2): string {
  if (!Number.isFinite(value)) return '0';
  try {
    return new Intl.NumberFormat(locale, {
      minimumFractionDigits: 0,
      maximumFractionDigits: maxDecimals,
    }).format(value);
  } catch {
    return String(value);
  }
}

export function calculateTotals(
  itemsBlocks: ItemsBlock[],
  totals: TotalsBlock,
): TotalsResult {
  let subtotal = 0;
  let itemDiscountTotal = 0;

  for (const block of itemsBlocks) {
    if (!block.enabled) continue;
    for (const item of block.items) {
      const gross = (item.qty || 0) * (item.price || 0);
      const disc = Math.max(0, Math.min(gross, item.discount || 0));
      subtotal += gross - disc;
      itemDiscountTotal += disc;
    }
  }

  const docDiscount =
    totals.discountType === 'percent'
      ? Math.max(0, Math.min(subtotal, subtotal * ((totals.discount || 0) / 100)))
      : Math.max(0, Math.min(subtotal, totals.discount || 0));

  const afterDiscount = Math.max(0, subtotal - docDiscount);
  const serviceRate = Math.max(0, totals.serviceChargeRate || 0);
  const taxRate = Math.max(0, totals.taxRate || 0);

  const serviceCharge = afterDiscount * (serviceRate / 100);
  const taxBase = totals.serviceBeforeTax ? afterDiscount + serviceCharge : afterDiscount;

  let taxAmount = 0;
  let preRoundTotal = 0;

  if (totals.taxInclusive) {
    taxAmount = taxRate > 0 ? taxBase - taxBase / (1 + taxRate / 100) : 0;
    preRoundTotal = totals.serviceBeforeTax ? taxBase : taxBase + serviceCharge;
  } else {
    taxAmount = taxBase * (taxRate / 100);
    preRoundTotal = afterDiscount + serviceCharge + taxAmount;
  }

  const step = totals.roundingStep > 0 ? totals.roundingStep : 0;
  const grandTotal = step > 0 ? Math.round(preRoundTotal / step) * step : Math.round(preRoundTotal);
  const rounding = grandTotal - Math.round(preRoundTotal);
  const paid = Math.max(0, totals.paid || 0);
  const change = Math.max(0, paid - grandTotal);

  return {
    subtotal,
    itemDiscountTotal,
    docDiscount,
    afterDiscount,
    serviceCharge,
    taxBase,
    taxAmount,
    preRoundTotal,
    rounding,
    grandTotal,
    paid,
    change,
  };
}
