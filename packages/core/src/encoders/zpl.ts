import { expandLabelBatch } from '../csv/parser.js';
import { sanitizeForEscPos } from '../layout/cp437.js';
import type { LabelConfig } from '../schema/types.js';
import { bytesToHex } from './escpos.js';
import type { LabelCommandOutput } from './tspl.js';

function cleanZpl(text: string): string {
  return sanitizeForEscPos(text).sanitized.replace(/\^|~/g, ' ');
}

export function encodeZpl(label: LabelConfig): LabelCommandOutput {
  const dotsPerMm = label.dpi === 300 ? 12 : 8;
  const widthDots = Math.round(label.widthMm * dotsPerMm);
  const heightDots = Math.round(label.heightMm * dotsPerMm);
  const padDots = Math.round(label.paddingMm * dotsPerMm);
  const copies = Math.max(1, label.copiesPerRow || 1);

  const expanded = expandLabelBatch(label);
  const chunks: string[] = [];

  for (const item of expanded) {
    const lines: string[] = [
      '^XA',
      '^CI28',
      `^PW${widthDots}`,
      `^LL${heightDots}`,
      '^LH0,0',
    ];

    if (label.showBorder) {
      lines.push(
        `^FO${padDots},${padDots}^GB${widthDots - padDots * 2},${heightDots - padDots * 2},2^FS`,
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
        cursorY += rowMaxH + 6;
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
      let elHeight = 0;

      if (el.type === 'divider') {
        flushRow();
        lines.push(`^FO${innerPad},${cursorY + 2}^GB${innerWidth},2,2^FS`);
        cursorY += 10;
        continue;
      }

      if (el.type === 'header') {
        const fontH = Math.max(20, Math.round((el.fontSizeMm ?? 3.2) * dotsPerMm));
        lines.push(`^FO${x},${cursorY}^A0N,${fontH},${Math.round(fontH * 0.85)}^FD${cleanZpl(el.value)}^FS`);
        elHeight = fontH + 4;
      } else if (el.type === 'field') {
        const val = cleanZpl(el.value);
        if (el.label) {
          lines.push(`^FO${x},${cursorY}^A0N,15,13^FD${cleanZpl(el.label)}^FS`);
          lines.push(`^FO${x},${cursorY + 16}^A0N,22,19^FD${val}^FS`);
          elHeight = 40;
        } else {
          lines.push(`^FO${x},${cursorY}^A0N,22,19^FD${val}^FS`);
          elHeight = 24;
        }
      } else if (el.type === 'barcode') {
        const barH = Math.max(32, Math.round((el.heightMm ?? 9) * dotsPerMm));
        const hri = el.showHri !== false ? 'Y' : 'N';
        const val = cleanZpl(el.value);
        if (el.barcodeFormat === 'EAN13') {
          lines.push(`^BY2,2,${barH}^FO${x},${cursorY}^BEN,${barH},${hri},N^FD${val}^FS`);
        } else if (el.barcodeFormat === 'CODE39') {
          lines.push(`^BY2,2,${barH}^FO${x},${cursorY}^B3N,N,${barH},${hri},N^FD${val}^FS`);
        } else {
          lines.push(`^BY2,2,${barH}^FO${x},${cursorY}^BCN,${barH},${hri},N,N^FD${val}^FS`);
        }
        elHeight = barH + (hri === 'Y' ? 22 : 4);
      } else if (el.type === 'qr') {
        const mag = Math.max(2, Math.min(8, Math.floor((el.heightMm ?? 12) * dotsPerMm / 25)));
        const ecc = el.ecc ?? 'M';
        lines.push(`^FO${x},${cursorY}^BQN,2,${mag}^FD${ecc}A,${cleanZpl(el.value)}^FS`);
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
    lines.push(`^PQ${copies},0,1,Y`);
    lines.push('^XZ');
    chunks.push(lines.join('\n'));
  }

  const script = `${chunks.join('\n\n')}\n`;
  const bytes = new TextEncoder().encode(script);

  return {
    script,
    bytes,
    hex: bytesToHex(bytes, 128),
    labelCount: expanded.length,
    totalBytes: bytes.length,
  };
}
