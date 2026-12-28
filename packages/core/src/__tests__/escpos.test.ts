import { describe, expect, it } from 'vitest';
import {
  clonePresetDocument,
  ditherRgbaToMonoBitmap,
  encodeEscPos,
  type QrBlock,
} from '../index.js';

function hasSequence(haystack: Uint8Array, needle: number[]): boolean {
  outer: for (let i = 0; i <= haystack.length - needle.length; i += 1) {
    for (let j = 0; j < needle.length; j += 1) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return true;
  }
  return false;
}

describe('ESC/POS encoder', () => {
  it('emits INIT, ALIGN, BOLD, SIZE, RASTER, QR-RASTER, FEED, and CUT bytes', () => {
    const doc = clonePresetDocument('coffee-58');
    const rgba = new Uint8ClampedArray(16 * 8 * 4).fill(0);
    for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
    const bmp = ditherRgbaToMonoBitmap(rgba, 16, 8, {
      method: 'threshold',
      threshold: 128,
      invert: false,
    });

    const out = encodeEscPos(doc, { bitmaps: { c_logo: bmp } });
    expect(out.totalBytes).toBeGreaterThan(100);
    expect(hasSequence(out.bytes, [0x1b, 0x40])).toBe(true); // INIT
    expect(hasSequence(out.bytes, [0x1b, 0x61, 0x01])).toBe(true); // ALIGN center
    expect(hasSequence(out.bytes, [0x1b, 0x45, 0x01])).toBe(true); // BOLD on
    expect(hasSequence(out.bytes, [0x1d, 0x21, 0x10])).toBe(true); // SIZE 2x1
    expect(hasSequence(out.bytes, [0x1d, 0x76, 0x30, 0x00])).toBe(true); // RASTER GS v 0
    expect(hasSequence(out.bytes, [0x1b, 0x64, 0x03])).toBe(true); // FEED 3
    expect(hasSequence(out.bytes, [0x1d, 0x56, 0x01])).toBe(true); // PARTIAL CUT
  });

  it('supports native QR command GS ( k and CODE128 subset {B barcode', () => {
    const doc = clonePresetDocument('retail-80');
    const qr: QrBlock = {
      id: 'qr_native',
      type: 'qr',
      enabled: true,
      value: 'https://example.com',
      size: 4,
      ecc: 'M',
      align: 'center',
      renderMode: 'native',
    };
    doc.blocks.splice(doc.blocks.length - 1, 0, qr);

    const out = encodeEscPos(doc);
    expect(hasSequence(out.bytes, [0x1d, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00])).toBe(true);
    expect(hasSequence(out.bytes, [0x1d, 0x6b, 0x49])).toBe(true); // CODE128
    expect(hasSequence(out.bytes, [0x7b, 0x42])).toBe(true); // {B subset
    expect(hasSequence(out.bytes, [0x1d, 0x56, 0x00])).toBe(true); // FULL CUT
  });
});
