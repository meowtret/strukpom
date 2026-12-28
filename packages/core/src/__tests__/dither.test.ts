import { describe, expect, it } from 'vitest';
import {
  alignWidthToByte,
  ditherRgbaToMonoBitmap,
  encodeGsV0,
} from '../index.js';

function createGradientRgba(width: number, height: number): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const v = Math.round((x / Math.max(1, width - 1)) * 255);
      rgba[idx] = v;
      rgba[idx + 1] = v;
      rgba[idx + 2] = v;
      rgba[idx + 3] = 255;
    }
  }
  return rgba;
}

describe('1-bit dithering & GS v 0 encoder', () => {
  it('rounds widths to multiples of 8', () => {
    expect(alignWidthToByte(203, 384)).toBe(200);
    expect(alignWidthToByte(205, 384)).toBe(208);
    expect(alignWidthToByte(500, 384)).toBe(384);
    expect(alignWidthToByte(3, 384)).toBe(8);
  });

  it('auto-pads non-multiple-of-8 widths and packs MSB-first', () => {
    const rgba = createGradientRgba(10, 4);
    const bmp = ditherRgbaToMonoBitmap(rgba, 10, 4, {
      method: 'threshold',
      threshold: 128,
      invert: false,
    });
    expect(bmp.widthPx).toBe(16);
    expect(bmp.widthPx % 8).toBe(0);
    expect(bmp.widthBytes).toBe(2);
    expect(bmp.data.length).toBe(8);
    // Left edge (0) is black (MSB=1), trailing padded bits are white (0)
    expect((bmp.data[0] & 0x80) !== 0).toBe(true);
    expect((bmp.data[1] & 0x01) === 0).toBe(true);
  });

  it('supports floyd-steinberg, atkinson, and invert', () => {
    const rgba = createGradientRgba(16, 8);
    const fs = ditherRgbaToMonoBitmap(rgba, 16, 8, {
      method: 'floyd-steinberg',
      threshold: 128,
      invert: false,
    });
    const fsInv = ditherRgbaToMonoBitmap(rgba, 16, 8, {
      method: 'floyd-steinberg',
      threshold: 128,
      invert: true,
    });
    const atk = ditherRgbaToMonoBitmap(rgba, 16, 8, {
      method: 'atkinson',
      threshold: 128,
      invert: false,
    });

    expect(fs.data[0] ^ fsInv.data[0]).toBe(0xff);
    expect(atk.data.length).toBe(fs.data.length);
  });

  it('encodes valid GS v 0 header bytes', () => {
    const rgba = createGradientRgba(16, 3);
    const bmp = ditherRgbaToMonoBitmap(rgba, 16, 3, {
      method: 'threshold',
      threshold: 128,
      invert: false,
    });
    const cmd = encodeGsV0(bmp);
    expect(Array.from(cmd.slice(0, 8))).toEqual([0x1d, 0x76, 0x30, 0x00, 0x02, 0x00, 0x03, 0x00]);
    expect(cmd.length).toBe(8 + 6);
  });
});
