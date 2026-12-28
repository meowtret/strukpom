import { describe, expect, it } from 'vitest';
import {
  collectDocumentWarnings,
  formatItemsBlock,
  formatKeyValueRow,
  getEffectiveColumns,
  sanitizeForEscPos,
  wrapText,
} from '../index.js';
import { clonePresetDocument } from '../presets/index.js';

describe('layout formatter & CP437 sanitizer', () => {
  it('halves effective columns for 2x1 and 2x2 sizes', () => {
    expect(getEffectiveColumns(32, '1x1')).toBe(32);
    expect(getEffectiveColumns(32, '1x2')).toBe(32);
    expect(getEffectiveColumns(32, '2x1')).toBe(16);
    expect(getEffectiveColumns(32, '2x2')).toBe(16);
    expect(getEffectiveColumns(48, '2x2')).toBe(24);
  });

  it('wraps text cleanly to 32 columns and preserves blank lines', () => {
    const lines = wrapText('Kopi Susu Gula Aren Premium Special Edition\n\nTerima kasih', 32);
    expect(lines.every((l) => l.length <= 32)).toBe(true);
    expect(lines).toContain('');
    expect(lines[lines.length - 1]).toBe('Terima kasih');
  });

  it('anchors right-side Rupiah values in KV rows without shifting', () => {
    const rows = formatKeyValueRow('Nama Produk Yang Sangat Panjang Sekali', 'Rp 1.250.000', 32);
    expect(rows.every((r) => r.length <= 32)).toBe(true);
    expect(rows[rows.length - 1].endsWith('Rp 1.250.000')).toBe(true);
    expect(rows[rows.length - 1].length).toBe(32);
  });

  it('formats Rp jutaan safely in 58mm two-line items layout', () => {
    const formatted = formatItemsBlock(
      {
        id: 'i1',
        type: 'items',
        enabled: true,
        layout: 'two-line',
        showHeader: true,
        items: [{ id: 'a', name: 'Mesin Espresso Commercial 2 Group', qty: 1, price: 1250000 }],
      },
      32,
      { symbol: 'Rp', locale: 'id-ID', decimals: 0, position: 'prefix' },
    );
    expect(formatted.every((l) => l.text.length <= 32)).toBe(true);
    expect(formatted.some((l) => l.text.includes('Rp 1.250.000'))).toBe(true);
  });

  it('formats single-line 80mm compact items aligned to 48 columns', () => {
    const formatted = formatItemsBlock(
      {
        id: 'i1',
        type: 'items',
        enabled: true,
        layout: 'single-line',
        showHeader: true,
        items: [{ id: 'a', name: 'Printer Thermal 80mm', qty: 2, price: 425000 }],
      },
      48,
      { symbol: 'Rp', locale: 'id-ID', decimals: 0, position: 'prefix' },
    );
    expect(formatted[0].text.length).toBe(48);
    expect(formatted[2].text.length).toBe(48);
  });

  it('detects unsupported emoji/Unicode and sanitizes typographic punctuation', () => {
    const res = sanitizeForEscPos('Harga “spesial” — Rp 10.000 × 2 ☕');
    expect(res.sanitized).toContain('"spesial" - Rp 10.000 x 2');
    expect(res.unsupportedChars).toContain('☕');

    const doc = clonePresetDocument('coffee-58');
    doc.blocks.push({
      id: 'emoji_blk',
      type: 'text',
      enabled: true,
      content: 'Enjoy your coffee 😊',
      align: 'center',
      bold: false,
      underline: false,
      invert: false,
      size: '1x1',
    });
    const warnings = collectDocumentWarnings(doc);
    expect(warnings.some((w) => w.code === 'NON_ASCII' && w.blockId === 'emoji_blk')).toBe(true);
  });
});
