import { expandLabelBatch } from '../csv/parser.js';
import { sanitizeForEscPos } from '../layout/cp437.js';
import type { LabelConfig } from '../schema/types.js';
import { bytesToHex } from './escpos.js';

export interface LabelCommandOutput {
  script: string;
  bytes: Uint8Array;
  hex: string;
  labelCount: number;
  totalBytes: number;
}

function escapeTsplString(text: string): string {
  return sanitizeForEscPos(text).sanitized.replace(/"/g, '\\"');
}

function tsplBarcodeType(format: 'CODE128' | 'EAN13' | 'CODE39' | undefined): string {
  if (format === 'EAN13') return 'EAN13';
  if (format === 'CODE39') return '39';
  return '128';
}

export function encodeTspl(label: LabelConfig): LabelCommandOutput {
  const dotsPerMm = label.dpi === 300 ? 12 : 8;
  const widthDots = Math.round(label.widthMm * dotsPerMm);
  const heightDots = Math.round(label.heightMm * dotsPerMm);
  const padDots = Math.round(label.paddingMm * dotsPerMm);
  const contentWidthDots = Math.max(40, widthDots - padDots * 2);
  const colWidthDots = Math.floor(contentWidthDots / 2);
  const copies = Math.max(1, label.copiesPerRow || 1);

  const expanded = expandLabelBatch(label);
  const chunks: string[] = [];

  for (const item of expanded) {
    const lines: string[] = [
      `SIZE ${label.widthMm} mm, ${label.heightMm} mm`,
      `GAP ${label.gapMm} mm, 0 mm`,
      'DIRECTION 1',
      'REFERENCE 0,0',
      'CLS',
    ];

    if (label.showBorder) {
      lines.push(
        `BOX ${padDots},${padDots},${widthDots - padDots},${heightDots - padDots},2`,
      );
    }

    const innerPad = label.showBorder ? padDots + 8 : padDots;
    const innerWidth = Math.max(40, widthDots - innerPad * 2);
    const halfWidth = Math.floor(innerWidth / 2);
    let cursorY = innerPad;
    let col = 0;
    let rowMaxH = 0;

    const flushRow = (): void => {
      if (col > 0) {
        cursorY += rowMaxH + 4;
        col = 0;
        rowMaxH = 0;
      }
    };

    for (const el of item.elements) {
      if (!el.enabled) continue;
      const span = el.colSpan === 1 ? 1 : 2;
      if (span === 2 || col >= 2) {
        flushRow();
      }

      const x = innerPad + col * halfWidth;
      const cellW = span === 2 ? innerWidth : halfWidth - 4;
      let elHeight = 0;

      if (el.type === 'divider') {
        flushRow();
        lines.push(`BAR ${innerPad},${cursorY + 3},${innerWidth},2`);
        cursorY += 10;
        continue;
      }

      if (el.type === 'header') {
        const fontId = label.dpi === 300 ? '4' : '3';
        const text = escapeTsplString(el.value);
        lines.push(`TEXT ${x},${cursorY},"${fontId}",0,1,1,"${text}"`);
        elHeight = Math.max(24, Math.round((el.fontSizeMm ?? 3.2) * dotsPerMm));
      } else if (el.type === 'field') {
        const lbl = el.label ? `${escapeTsplString(el.label)}` : '';
        const val = escapeTsplString(el.value);
        const fontSmall = '1';
        const fontVal = el.bold ? '2' : '2';
        if (lbl) {
          lines.push(`TEXT ${x},${cursorY},"${fontSmall}",0,1,1,"${lbl}"`);
          lines.push(`TEXT ${x},${cursorY + 14},"${fontVal}",0,1,1,"${val}"`);
          elHeight = 36;
        } else {
          lines.push(`TEXT ${x},${cursorY},"${fontVal}",0,1,1,"${val}"`);
          elHeight = 22;
        }
      } else if (el.type === 'barcode') {
        const barH = Math.max(32, Math.round((el.heightMm ?? 9) * dotsPerMm));
        const val = escapeTsplString(el.value);
        const hri = el.showHri !== false ? 1 : 0;
        const type = tsplBarcodeType(el.barcodeFormat);
        const narrow = cellW > 320 ? 2 : 2;
        lines.push(`BARCODE ${x},${cursorY},"${type}",${barH},${hri},0,${narrow},2,"${val}"`);
        elHeight = barH + (hri ? 22 : 4);
      } else if (el.type === 'qr') {
        const val = escapeTsplString(el.value);
        const ecc = el.ecc ?? 'M';
        const cellSize = Math.max(2, Math.min(8, Math.floor((el.heightMm ?? 12) * dotsPerMm / 25)));
        lines.push(`QRCODE ${x},${cursorY},${ecc},${cellSize},A,0,"${val}"`);
        elHeight = Math.max(64, Math.round((el.heightMm ?? 12) * dotsPerMm));
      }

      if (span === 2) {
        cursorY += elHeight + 6;
      } else {
        rowMaxH = Math.max(rowMaxH, elHeight);
        col += 1;
        if (col >= 2) {
          flushRow();
        }
      }
    }

    flushRow();
    // Ensure unused warning doesn't happen
    void colWidthDots;
    lines.push(`PRINT ${copies},1`);
    chunks.push(lines.join('\r\n'));
  }

  const script = `${chunks.join('\r\n\r\n')}\r\n`;
  const bytes = new TextEncoder().encode(script);

  return {
    script,
    bytes,
    hex: bytesToHex(bytes, 128),
    labelCount: expanded.length,
    totalBytes: bytes.length,
  };
}
