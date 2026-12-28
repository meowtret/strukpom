import { interpolateTemplate } from '../schema/templates.js';
import type {
  AlignType,
  CurrencyConfig,
  ItemsBlock,
  LayoutWarning,
  TextSize,
  ThermalDocument,
  TotalsBlock,
} from '../schema/types.js';
import { formatCurrency, formatNumber, type TotalsResult } from '../totals/calculator.js';
import { sanitizeForEscPos } from './cp437.js';

export interface FormattedLine {
  text: string;
  align?: AlignType;
  bold?: boolean;
  underline?: boolean;
  invert?: boolean;
}

export function getEffectiveColumns(baseCols: number, size: TextSize): number {
  if (size === '2x1' || size === '2x2') {
    return Math.max(1, Math.floor(baseCols / 2));
  }
  return Math.max(1, baseCols);
}

export function wrapText(text: string, cols: number): string[] {
  const maxCols = Math.max(1, cols);
  const rawLines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const result: string[] = [];

  for (const rawLine of rawLines) {
    if (rawLine.length === 0) {
      result.push('');
      continue;
    }

    const words = rawLine.split(' ');
    let current = '';

    for (const word of words) {
      if (word.length === 0) {
        if (current.length < maxCols) {
          current += current ? ' ' : '';
        }
        continue;
      }

      if (word.length > maxCols) {
        if (current) {
          result.push(current);
          current = '';
        }
        let offset = 0;
        while (offset < word.length) {
          result.push(word.slice(offset, offset + maxCols));
          offset += maxCols;
        }
        continue;
      }

      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= maxCols) {
        current += ` ${word}`;
      } else {
        result.push(current);
        current = word;
      }
    }

    if (current) {
      result.push(current);
    }
  }

  return result;
}

export function alignLine(text: string, cols: number, align: AlignType): string {
  const maxCols = Math.max(1, cols);
  if (text.length >= maxCols) return text.slice(0, maxCols);
  const space = maxCols - text.length;
  if (align === 'right') {
    return ' '.repeat(space) + text;
  }
  if (align === 'center') {
    const leftPad = Math.floor(space / 2);
    return ' '.repeat(leftPad) + text + ' '.repeat(space - leftPad);
  }
  return text + ' '.repeat(space);
}

export function formatKeyValueRow(left: string, right: string, cols: number): string[] {
  const maxCols = Math.max(4, cols);
  const rightSafe = right.trim();
  const leftSafe = left.trim();

  if (!rightSafe) {
    return wrapText(leftSafe, maxCols);
  }

  if (leftSafe.length + 1 + rightSafe.length <= maxCols) {
    const gap = maxCols - leftSafe.length - rightSafe.length;
    return [leftSafe + ' '.repeat(gap) + rightSafe];
  }

  // Right value stays anchored on the last line so currency/numbers never shift off-column.
  const availableLeft = Math.max(4, maxCols - rightSafe.length - 1);
  if (rightSafe.length >= maxCols - 2) {
    return [...wrapText(leftSafe, maxCols), alignLine(rightSafe, maxCols, 'right')];
  }

  const wrappedLeft = wrapText(leftSafe, maxCols);
  const lastLeft = wrappedLeft[wrappedLeft.length - 1] ?? '';

  if (lastLeft.length <= availableLeft) {
    const gap = maxCols - lastLeft.length - rightSafe.length;
    return [
      ...wrappedLeft.slice(0, -1),
      lastLeft + ' '.repeat(gap) + rightSafe,
    ];
  }

  const lines = wrapText(leftSafe, availableLeft);
  if (lines.length === 1) {
    const gap = maxCols - lines[0].length - rightSafe.length;
    return [lines[0] + ' '.repeat(Math.max(1, gap)) + rightSafe];
  }
  return [
    ...lines.slice(0, -1),
    lines[lines.length - 1] +
      ' '.repeat(Math.max(1, maxCols - lines[lines.length - 1].length - rightSafe.length)) +
      rightSafe,
  ];
}

export function formatItemsBlock(
  block: ItemsBlock,
  cols: number,
  currency: CurrencyConfig,
  vars: Record<string, string> = {},
  preserveTokens = false,
): FormattedLine[] {
  const lines: FormattedLine[] = [];

  if (block.layout === 'single-line' && cols >= 38) {
    const qtyColWidth = 6;
    const longestTotal = block.items.reduce((max, item) => {
      const str = formatCurrency((item.qty || 0) * (item.price || 0), currency);
      return Math.max(max, str.length);
    }, 10);
    const totalColWidth = Math.min(Math.floor(cols * 0.36), Math.max(13, longestTotal + 1));
    const nameColWidth = Math.max(12, cols - qtyColWidth - totalColWidth);

    if (block.showHeader) {
      const hdr =
        'ITEM'.padEnd(nameColWidth) +
        'QTY'.padStart(qtyColWidth) +
        'TOTAL'.padStart(totalColWidth);
      lines.push({ text: hdr, bold: true });
      lines.push({ text: '-'.repeat(cols) });
    }

    for (const item of block.items) {
      const nameText = interpolateTemplate(item.name, vars, preserveTokens);
      const qtyStr =
        item.unit && item.unit.trim()
          ? `${formatNumber(item.qty, currency.locale, 2)}${item.unit}`
          : `${formatNumber(item.qty, currency.locale, 2)}x`;
      const gross = (item.qty || 0) * (item.price || 0);
      const totalStr = formatCurrency(gross, currency);
      const wrappedName = wrapText(nameText, Math.max(8, nameColWidth - 1));

      wrappedName.forEach((seg, idx) => {
        if (idx === 0) {
          const line =
            seg.padEnd(nameColWidth) +
            qtyStr.slice(0, qtyColWidth).padStart(qtyColWidth) +
            totalStr.padStart(totalColWidth);
          lines.push({ text: line });
        } else {
          lines.push({ text: seg });
        }
      });

      if (item.note && item.note.trim()) {
        const noteText = interpolateTemplate(item.note, vars, preserveTokens);
        for (const nl of wrapText(`  + ${noteText}`, cols)) {
          lines.push({ text: nl });
        }
      }

      if (item.discount && item.discount > 0) {
        const discLines = formatKeyValueRow(
          '  Diskon item',
          `-${formatCurrency(item.discount, currency)}`,
          cols,
        );
        discLines.forEach((t) => lines.push({ text: t }));
      }
    }
    return lines;
  }

  // Two-line default layout (bulletproof for 58mm & large IDR amounts like Rp 1.250.000)
  if (block.showHeader) {
    formatKeyValueRow('ITEM', 'SUBTOTAL', cols).forEach((text) =>
      lines.push({ text, bold: true }),
    );
    lines.push({ text: '-'.repeat(cols) });
  }

  for (const item of block.items) {
    const nameText = interpolateTemplate(item.name, vars, preserveTokens);
    for (const nl of wrapText(nameText, cols)) {
      lines.push({ text: nl, bold: false });
    }

    if (item.note && item.note.trim()) {
      const noteText = interpolateTemplate(item.note, vars, preserveTokens);
      for (const noteLine of wrapText(`  * ${noteText}`, cols)) {
        lines.push({ text: noteLine });
      }
    }

    const qtyFormatted = formatNumber(item.qty, currency.locale, 2);
    const unitLabel = item.unit ? ` ${item.unit}` : '';
    const leftExpr = `${qtyFormatted}${unitLabel} x ${formatCurrency(item.price, currency)}`;
    const gross = (item.qty || 0) * (item.price || 0);
    const rightExpr = formatCurrency(gross, currency);

    for (const kvLine of formatKeyValueRow(leftExpr, rightExpr, cols)) {
      lines.push({ text: kvLine });
    }

    if (item.discount && item.discount > 0) {
      for (const dl of formatKeyValueRow(
        '  Diskon item',
        `-${formatCurrency(item.discount, currency)}`,
        cols,
      )) {
        lines.push({ text: dl });
      }
    }
  }

  return lines;
}

export function formatTotalsBlock(
  result: TotalsResult,
  totals: TotalsBlock,
  cols: number,
  currency: CurrencyConfig,
): FormattedLine[] {
  const lines: FormattedLine[] = [];

  if (totals.showSubtotal) {
    formatKeyValueRow('Subtotal', formatCurrency(result.subtotal, currency), cols).forEach(
      (text) => lines.push({ text }),
    );
  }

  if (result.docDiscount > 0) {
    const label =
      totals.discountType === 'percent' ? `Diskon (${totals.discount}%)` : 'Diskon';
    formatKeyValueRow(label, `-${formatCurrency(result.docDiscount, currency)}`, cols).forEach(
      (text) => lines.push({ text }),
    );
  }

  if (totals.serviceChargeRate > 0) {
    formatKeyValueRow(
      `Service (${totals.serviceChargeRate}%)`,
      formatCurrency(result.serviceCharge, currency),
      cols,
    ).forEach((text) => lines.push({ text }));
  }

  if (totals.taxRate > 0) {
    const taxSuffix = totals.taxInclusive ? ' incl.' : '';
    formatKeyValueRow(
      `${totals.taxLabel || 'PPN'} (${totals.taxRate}%${taxSuffix})`,
      formatCurrency(result.taxAmount, currency),
      cols,
    ).forEach((text) => lines.push({ text }));
  }

  if (result.rounding !== 0) {
    const sign = result.rounding > 0 ? '+' : '';
    formatKeyValueRow(
      'Pembulatan',
      `${sign}${formatCurrency(result.rounding, currency)}`,
      cols,
    ).forEach((text) => lines.push({ text }));
  }

  lines.push({ text: '='.repeat(cols) });
  formatKeyValueRow('TOTAL', formatCurrency(result.grandTotal, currency), cols).forEach(
    (text) => lines.push({ text, bold: true }),
  );

  if (totals.paid > 0) {
    lines.push({ text: '-'.repeat(cols) });
    formatKeyValueRow(
      totals.paymentLabel || 'Tunai',
      formatCurrency(result.paid, currency),
      cols,
    ).forEach((text) => lines.push({ text }));
    if (totals.showChange) {
      formatKeyValueRow('Kembali', formatCurrency(result.change, currency), cols).forEach(
        (text) => lines.push({ text, bold: true }),
      );
    }
  }

  return lines;
}

export function isValidBarcodeValue(value: string, format: 'CODE128' | 'EAN13' | 'CODE39'): boolean {
  if (!value.trim()) return false;
  if (format === 'EAN13') {
    return /^\d{12,13}$/.test(value.trim());
  }
  if (format === 'CODE39') {
    return /^[0-9A-Z\-.\s$/+%]+$/.test(value.trim());
  }
  return /^[\x20-\x7E]+$/.test(value);
}

export function collectDocumentWarnings(
  doc: ThermalDocument,
  preserveTokens = false,
): LayoutWarning[] {
  const warnings: LayoutWarning[] = [];

  for (const block of doc.blocks) {
    if (!block.enabled) continue;

    const textsToCheck: string[] = [];
    if (block.type === 'text') {
      textsToCheck.push(interpolateTemplate(block.content, doc.variables, preserveTokens));
    } else if (block.type === 'kv') {
      block.rows.forEach((r) => {
        textsToCheck.push(interpolateTemplate(r.left, doc.variables, preserveTokens));
        textsToCheck.push(interpolateTemplate(r.right, doc.variables, preserveTokens));
      });
    } else if (block.type === 'items') {
      block.items.forEach((item) => {
        textsToCheck.push(interpolateTemplate(item.name, doc.variables, preserveTokens));
        if (item.note) {
          textsToCheck.push(interpolateTemplate(item.note, doc.variables, preserveTokens));
        }
      });
    } else if (block.type === 'cut' && block.footerMessage) {
      textsToCheck.push(interpolateTemplate(block.footerMessage, doc.variables, preserveTokens));
    } else if (block.type === 'qr') {
      const val = interpolateTemplate(block.value, doc.variables, preserveTokens);
      if (block.caption) {
        textsToCheck.push(interpolateTemplate(block.caption, doc.variables, preserveTokens));
      }
      if (!val.trim()) {
        warnings.push({
          blockId: block.id,
          code: 'BARCODE_INVALID',
          message: 'QR code value is empty.',
        });
      }
    } else if (block.type === 'barcode') {
      const val = interpolateTemplate(block.value, doc.variables, preserveTokens);
      if (!isValidBarcodeValue(val, block.format)) {
        warnings.push({
          blockId: block.id,
          code: 'BARCODE_INVALID',
          message:
            block.format === 'EAN13'
              ? 'EAN13 requires 12 or 13 digits only.'
              : block.format === 'CODE39'
                ? 'CODE39 supports uppercase A-Z, 0-9, and - . $ / + %.'
                : 'Barcode value contains unsupported characters or is empty.',
        });
      }
    }

    if (textsToCheck.length > 0) {
      const badChars = new Set<string>();
      for (const t of textsToCheck) {
        const { unsupportedChars } = sanitizeForEscPos(t);
        unsupportedChars.forEach((c) => badChars.add(c));
      }
      if (badChars.size > 0) {
        const chars = Array.from(badChars);
        warnings.push({
          blockId: block.id,
          code: 'NON_ASCII',
          chars,
          message: `Non-CP437 characters detected (${chars.join(' ')}). Fallback ASCII will be used in ESC/POS output.`,
        });
      }
    }
  }

  return warnings;
}
