import QRCode from 'qrcode';
import { sanitizeForEscPos } from '../layout/cp437.js';
import {
  collectDocumentWarnings,
  formatItemsBlock,
  formatKeyValueRow,
  formatTotalsBlock,
  getEffectiveColumns,
  isValidBarcodeValue,
  wrapText,
} from '../layout/formatter.js';
import { encodeGsV0 } from '../raster/dither.js';
import { interpolateTemplate } from '../schema/templates.js';
import type {
  AlignType,
  BarcodeBlock,
  FontType,
  ItemsBlock,
  LayoutWarning,
  MonoBitmap,
  QrBlock,
  TextSize,
  ThermalDocument,
} from '../schema/types.js';
import { getPaperColumns } from '../schema/types.js';
import { calculateTotals } from '../totals/calculator.js';

export interface EscPosSegment {
  label: string;
  description: string;
  bytes: Uint8Array;
  hex: string;
}

export interface EscPosOutput {
  bytes: Uint8Array;
  hex: string;
  base64: string;
  totalBytes: number;
  segments: EscPosSegment[];
  warnings: LayoutWarning[];
}

export interface EncodeEscPosOptions {
  bitmaps?: Record<string, MonoBitmap>;
  preserveVariables?: boolean;
}

export function bytesToHex(bytes: Uint8Array, maxBytes?: number): string {
  const slice = maxBytes !== undefined && bytes.length > maxBytes ? bytes.subarray(0, maxBytes) : bytes;
  const hex = Array.from(slice, (b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
  if (maxBytes !== undefined && bytes.length > maxBytes) {
    return `${hex} ... (+${bytes.length - maxBytes} bytes)`;
  }
  return hex;
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function encodeAscii(text: string): number[] {
  const { sanitized } = sanitizeForEscPos(text);
  const out: number[] = [];
  for (let i = 0; i < sanitized.length; i += 1) {
    const code = sanitized.charCodeAt(i);
    out.push(code <= 0x7f ? code : 0x3f);
  }
  return out;
}

function alignByte(align: AlignType): number {
  if (align === 'center') return 0x01;
  if (align === 'right') return 0x02;
  return 0x00;
}

function sizeByte(size: TextSize): number {
  if (size === '2x1') return 0x10;
  if (size === '1x2') return 0x01;
  if (size === '2x2') return 0x11;
  return 0x00;
}

function fontByte(font: FontType): number {
  return font === 'B' ? 0x01 : 0x00;
}

function eccByte(ecc: QrBlock['ecc']): number {
  if (ecc === 'L') return 48;
  if (ecc === 'Q') return 50;
  if (ecc === 'H') return 51;
  return 49; // M
}

export function buildQrRasterBitmap(
  value: string,
  moduleSize: number,
  ecc: QrBlock['ecc'],
): MonoBitmap {
  const qr = QRCode.create(value || ' ', { errorCorrectionLevel: ecc });
  const modulesCount = qr.modules.size;
  const quietZone = 2;
  const scale = Math.max(2, Math.min(8, Math.round(moduleSize)));
  const contentWidth = (modulesCount + quietZone * 2) * scale;
  const paddedWidth = Math.ceil(contentWidth / 8) * 8;
  const widthBytes = paddedWidth / 8;
  const heightPx = contentWidth;
  const data = new Uint8Array(widthBytes * heightPx);
  const leftOffset = Math.floor((paddedWidth - contentWidth) / 2);

  for (let row = 0; row < modulesCount; row += 1) {
    for (let col = 0; col < modulesCount; col += 1) {
      if (!qr.modules.get(row, col)) continue;
      const startY = (row + quietZone) * scale;
      const startX = leftOffset + (col + quietZone) * scale;
      for (let dy = 0; dy < scale; dy += 1) {
        const y = startY + dy;
        for (let dx = 0; dx < scale; dx += 1) {
          const x = startX + dx;
          data[y * widthBytes + (x >> 3)] |= 0x80 >> (x & 7);
        }
      }
    }
  }

  return {
    widthPx: paddedWidth,
    heightPx,
    widthBytes,
    data,
  };
}

function encodeNativeQr(block: QrBlock, value: string): number[] {
  const dataBytes = encodeAscii(value);
  const storeLen = dataBytes.length + 3;
  const pL = storeLen & 0xff;
  const pH = (storeLen >> 8) & 0xff;
  const moduleSize = Math.max(1, Math.min(16, Math.round(block.size)));

  return [
    // Select QR model 2
    0x1d, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00,
    // Set module size
    0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, moduleSize,
    // Set error correction level
    0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, eccByte(block.ecc),
    // Store data in symbol storage area
    0x1d, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30, ...dataBytes,
    // Print symbol
    0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30,
  ];
}

function encodeBarcode1D(block: BarcodeBlock, value: string): number[] {
  const safeValue = value.trim();
  if (!safeValue || !isValidBarcodeValue(safeValue, block.format)) {
    return [];
  }

  const height = Math.max(1, Math.min(255, Math.round(block.height)));
  const width = Math.max(1, Math.min(6, Math.round(block.moduleWidth)));
  const hriPos = block.showHri ? 0x02 : 0x00;

  const bytes: number[] = [
    0x1b, 0x61, alignByte(block.align),
    0x1d, 0x48, hriPos, // HRI below barcode
    0x1d, 0x66, 0x00, // HRI Font A
    0x1d, 0x68, height, // Barcode height
    0x1d, 0x77, width, // Barcode module width
  ];

  if (block.format === 'EAN13') {
    const digits = encodeAscii(safeValue.slice(0, 13));
    // Function A/B: 1D 6B 43 len data
    bytes.push(0x1d, 0x6b, 0x43, digits.length, ...digits);
  } else if (block.format === 'CODE39') {
    const codeBytes = encodeAscii(safeValue.toUpperCase());
    bytes.push(0x1d, 0x6b, 0x45, codeBytes.length, ...codeBytes);
  } else {
    // CODE128 subset {B (0x7B, 0x42)
    const content = encodeAscii(safeValue);
    const payload = [0x7b, 0x42, ...content];
    bytes.push(0x1d, 0x6b, 0x49, payload.length, ...payload);
  }

  bytes.push(0x0a, 0x1b, 0x61, 0x00);
  return bytes;
}

export function encodeEscPos(
  doc: ThermalDocument,
  options: EncodeEscPosOptions = {},
): EscPosOutput {
  const segments: EscPosSegment[] = [];
  const allChunks: number[] = [];
  const preserve = Boolean(options.preserveVariables);
  const warnings = collectDocumentWarnings(doc, preserve);
  const bitmaps = options.bitmaps ?? {};
  const enabledItemsBlocks = doc.blocks.filter(
    (b): b is ItemsBlock => b.type === 'items' && b.enabled,
  );

  const pushSegment = (label: string, description: string, raw: number[] | Uint8Array): void => {
    const arr = raw instanceof Uint8Array ? raw : Uint8Array.from(raw);
    if (arr.length === 0) return;
    segments.push({
      label,
      description,
      bytes: arr,
      hex: bytesToHex(arr, 48),
    });
    for (let i = 0; i < arr.length; i += 1) {
      allChunks.push(arr[i]);
    }
  };

  // INIT + CP437 + Default Font
  pushSegment(
    'INIT',
    `Initialize printer, CP437 codepage, Font ${doc.paper.font}`,
    [0x1b, 0x40, 0x1b, 0x74, 0x00, 0x1b, 0x4d, fontByte(doc.paper.font)],
  );

  const defaultFont = doc.paper.font;
  const baseCols = getPaperColumns(doc.paper.widthMm, defaultFont);

  for (const block of doc.blocks) {
    if (!block.enabled) continue;

    switch (block.type) {
      case 'logo': {
        const bitmap = bitmaps[block.id];
        if (!bitmap) break;
        const cmd: number[] = [0x1b, 0x61, alignByte(block.align)];
        const raster = encodeGsV0(bitmap);
        const combined = new Uint8Array(cmd.length + raster.length + 4);
        combined.set(cmd, 0);
        combined.set(raster, cmd.length);
        combined.set([0x0a, 0x1b, 0x61, 0x00], cmd.length + raster.length);
        pushSegment(
          'RASTER',
          `GS v 0 logo (${bitmap.widthPx}×${bitmap.heightPx}px, ${bitmap.widthBytes} B/row)`,
          combined,
        );
        break;
      }

      case 'text': {
        const blockFont = block.font ?? defaultFont;
        const effCols = getEffectiveColumns(
          getPaperColumns(doc.paper.widthMm, blockFont),
          block.size,
        );
        const content = interpolateTemplate(block.content, doc.variables, preserve);
        const wrapped = wrapText(content, effCols);
        const bytes: number[] = [
          0x1b, 0x4d, fontByte(blockFont),
          0x1b, 0x61, alignByte(block.align),
          0x1b, 0x45, block.bold ? 0x01 : 0x00,
          0x1b, 0x2d, block.underline ? 0x01 : 0x00,
          0x1d, 0x42, block.invert ? 0x01 : 0x00,
          0x1d, 0x21, sizeByte(block.size),
        ];
        for (const line of wrapped) {
          bytes.push(...encodeAscii(line), 0x0a);
        }
        // Reset formatting
        bytes.push(
          0x1d, 0x21, 0x00,
          0x1d, 0x42, 0x00,
          0x1b, 0x2d, 0x00,
          0x1b, 0x45, 0x00,
          0x1b, 0x61, 0x00,
          0x1b, 0x4d, fontByte(defaultFont),
        );
        pushSegment(
          'TEXT',
          `Align ${block.align}, size ${block.size}${block.bold ? ', bold' : ''} (${wrapped.length} lines)`,
          bytes,
        );
        break;
      }

      case 'kv': {
        const blockFont = block.font ?? defaultFont;
        const cols = getPaperColumns(doc.paper.widthMm, blockFont);
        const bytes: number[] = [0x1b, 0x4d, fontByte(blockFont), 0x1b, 0x61, 0x00];
        for (const row of block.rows) {
          const left = interpolateTemplate(row.left, doc.variables, preserve);
          const right = interpolateTemplate(row.right, doc.variables, preserve);
          if (row.bold) bytes.push(0x1b, 0x45, 0x01);
          for (const line of formatKeyValueRow(left, right, cols)) {
            bytes.push(...encodeAscii(line), 0x0a);
          }
          if (row.bold) bytes.push(0x1b, 0x45, 0x00);
        }
        bytes.push(0x1b, 0x4d, fontByte(defaultFont));
        pushSegment('KV', `${block.rows.length} key-value row(s) (${cols} col)`, bytes);
        break;
      }

      case 'divider': {
        const bytes: number[] = [0x1b, 0x61, 0x00];
        if (block.char === ' ') {
          const count = Math.max(1, block.blankLines || 1);
          bytes.push(0x1b, 0x64, count);
          pushSegment('FEED', `${count} blank line(s)`, bytes);
        } else {
          bytes.push(...encodeAscii(block.char.repeat(baseCols)), 0x0a);
          if (block.blankLines && block.blankLines > 0) {
            bytes.push(0x1b, 0x64, block.blankLines);
          }
          pushSegment('RULE', `Divider "${block.char}" × ${baseCols} cols`, bytes);
        }
        break;
      }

      case 'items': {
        const formatted = formatItemsBlock(block, baseCols, doc.currency, doc.variables, preserve);
        const bytes: number[] = [0x1b, 0x61, 0x00];
        for (const line of formatted) {
          if (line.bold) bytes.push(0x1b, 0x45, 0x01);
          bytes.push(...encodeAscii(line.text), 0x0a);
          if (line.bold) bytes.push(0x1b, 0x45, 0x00);
        }
        pushSegment(
          'ITEMS',
          `${block.items.length} item(s), ${block.layout} (${formatted.length} lines)`,
          bytes,
        );
        break;
      }

      case 'totals': {
        const result = calculateTotals(enabledItemsBlocks, block);
        const formatted = formatTotalsBlock(result, block, baseCols, doc.currency);
        const bytes: number[] = [0x1b, 0x61, 0x00];
        for (const line of formatted) {
          if (line.bold) bytes.push(0x1b, 0x45, 0x01);
          bytes.push(...encodeAscii(line.text), 0x0a);
          if (line.bold) bytes.push(0x1b, 0x45, 0x00);
        }
        pushSegment('TOTALS', `Grand total calculation (${formatted.length} lines)`, bytes);
        break;
      }

      case 'qr': {
        const val = interpolateTemplate(block.value, doc.variables, preserve);
        if (!val.trim()) break;
        const bytes: number[] = [0x1b, 0x61, alignByte(block.align)];
        if (block.renderMode === 'raster') {
          const qrBitmap = buildQrRasterBitmap(val, block.size, block.ecc);
          const raster = encodeGsV0(qrBitmap);
          for (let i = 0; i < raster.length; i += 1) {
            bytes.push(raster[i]);
          }
        } else {
          bytes.push(...encodeNativeQr(block, val));
        }
        bytes.push(0x0a);
        if (block.caption && block.caption.trim()) {
          const cap = interpolateTemplate(block.caption, doc.variables, preserve);
          for (const line of wrapText(cap, baseCols)) {
            bytes.push(...encodeAscii(line), 0x0a);
          }
        }
        bytes.push(0x1b, 0x61, 0x00);
        pushSegment(
          block.renderMode === 'raster' ? 'QR-BMP' : 'QR-CMD',
          `QR (${block.renderMode}, ECC ${block.ecc}, size ${block.size})`,
          bytes,
        );
        break;
      }

      case 'barcode': {
        const val = interpolateTemplate(block.value, doc.variables, preserve);
        const barBytes = encodeBarcode1D(block, val);
        if (barBytes.length > 0) {
          pushSegment(
            'BARCODE',
            `${block.format} h=${block.height} w=${block.moduleWidth}`,
            barBytes,
          );
        }
        break;
      }

      case 'cut': {
        const bytes: number[] = [];
        if (block.footerMessage && block.footerMessage.trim()) {
          const msg = interpolateTemplate(block.footerMessage, doc.variables, preserve);
          bytes.push(0x1b, 0x61, alignByte(block.footerAlign ?? 'center'));
          for (const line of wrapText(msg, baseCols)) {
            bytes.push(...encodeAscii(line), 0x0a);
          }
          bytes.push(0x1b, 0x61, 0x00);
        }
        if (block.feedLines > 0) {
          bytes.push(0x1b, 0x64, Math.min(255, block.feedLines));
        }
        if (block.cutMode === 'partial') {
          bytes.push(0x1d, 0x56, 0x01);
        } else if (block.cutMode === 'full') {
          bytes.push(0x1d, 0x56, 0x00);
        }
        pushSegment(
          'CUT',
          `Feed ${block.feedLines} lines, ${block.cutMode} cut`,
          bytes,
        );
        break;
      }
    }
  }

  const finalBytes = Uint8Array.from(allChunks);
  if (finalBytes.length > 32768) {
    warnings.push({
      blockId: 'doc',
      code: 'BUFFER_LARGE',
      message: `ESC/POS payload is ${finalBytes.length} bytes (>32 KB). Older Bluetooth printers may drop large raster buffers.`,
    });
  }

  return {
    bytes: finalBytes,
    hex: bytesToHex(finalBytes),
    base64: bytesToBase64(finalBytes),
    totalBytes: finalBytes.length,
    segments,
    warnings,
  };
}
