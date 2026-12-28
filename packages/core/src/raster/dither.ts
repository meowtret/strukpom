import type { DitherMethod, MonoBitmap } from '../schema/types.js';

export interface DitherOptions {
  method: DitherMethod;
  threshold: number;
  invert: boolean;
}

export function alignWidthToByte(widthPx: number, maxWidthPx = 576): number {
  const clamped = Math.min(maxWidthPx, Math.max(8, Math.round(widthPx)));
  const aligned = Math.round(clamped / 8) * 8;
  return Math.min(maxWidthPx, Math.max(8, aligned));
}

export function ditherRgbaToMonoBitmap(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: DitherOptions,
): MonoBitmap {
  const safeWidth = Math.max(1, Math.floor(width));
  const safeHeight = Math.max(1, Math.floor(height));
  const paddedWidth = Math.ceil(safeWidth / 8) * 8;
  const widthBytes = paddedWidth / 8;
  const threshold = Math.max(0, Math.min(255, options.threshold));

  // Grayscale buffer padded with white (255) on any trailing byte-alignment columns
  const gray = new Float32Array(paddedWidth * safeHeight);
  gray.fill(255);

  for (let y = 0; y < safeHeight; y += 1) {
    for (let x = 0; x < safeWidth; x += 1) {
      const idx = (y * safeWidth + x) * 4;
      const r = rgba[idx] ?? 255;
      const g = rgba[idx + 1] ?? 255;
      const b = rgba[idx + 2] ?? 255;
      const a = (rgba[idx + 3] ?? 255) / 255;
      // Composite transparent pixels over white thermal paper
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) * a + 255 * (1 - a);
      gray[y * paddedWidth + x] = lum;
    }
  }

  const data = new Uint8Array(widthBytes * safeHeight);

  const setBlackDot = (x: number, y: number): void => {
    const byteIdx = y * widthBytes + (x >> 3);
    const bitMask = 0x80 >> (x & 7);
    data[byteIdx] |= bitMask;
  };

  if (options.method === 'floyd-steinberg') {
    for (let y = 0; y < safeHeight; y += 1) {
      for (let x = 0; x < paddedWidth; x += 1) {
        const i = y * paddedWidth + x;
        const oldVal = gray[i];
        const newVal = oldVal < threshold ? 0 : 255;
        const err = oldVal - newVal;
        gray[i] = newVal;

        if (x + 1 < paddedWidth) gray[i + 1] += err * (7 / 16);
        if (y + 1 < safeHeight) {
          if (x > 0) gray[i + paddedWidth - 1] += err * (3 / 16);
          gray[i + paddedWidth] += err * (5 / 16);
          if (x + 1 < paddedWidth) gray[i + paddedWidth + 1] += err * (1 / 16);
        }
      }
    }
  } else if (options.method === 'atkinson') {
    for (let y = 0; y < safeHeight; y += 1) {
      for (let x = 0; x < paddedWidth; x += 1) {
        const i = y * paddedWidth + x;
        const oldVal = gray[i];
        const newVal = oldVal < threshold ? 0 : 255;
        const err = (oldVal - newVal) / 8;
        gray[i] = newVal;

        if (x + 1 < paddedWidth) gray[i + 1] += err;
        if (x + 2 < paddedWidth) gray[i + 2] += err;
        if (y + 1 < safeHeight) {
          if (x > 0) gray[i + paddedWidth - 1] += err;
          gray[i + paddedWidth] += err;
          if (x + 1 < paddedWidth) gray[i + paddedWidth + 1] += err;
        }
        if (y + 2 < safeHeight) {
          gray[i + paddedWidth * 2] += err;
        }
      }
    }
  }

  for (let y = 0; y < safeHeight; y += 1) {
    for (let x = 0; x < paddedWidth; x += 1) {
      const i = y * paddedWidth + x;
      const isBlack = options.method === 'threshold' ? gray[i] < threshold : gray[i] < 128;
      const finalBlack = options.invert ? !isBlack : isBlack;
      if (finalBlack) {
        setBlackDot(x, y);
      }
    }
  }

  return {
    widthPx: paddedWidth,
    heightPx: safeHeight,
    widthBytes,
    data,
  };
}

export function monoBitmapToRgba(bitmap: MonoBitmap): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(bitmap.widthPx * bitmap.heightPx * 4);
  for (let y = 0; y < bitmap.heightPx; y += 1) {
    for (let x = 0; x < bitmap.widthPx; x += 1) {
      const byteIdx = y * bitmap.widthBytes + (x >> 3);
      const isBlack = (bitmap.data[byteIdx] & (0x80 >> (x & 7))) !== 0;
      const outIdx = (y * bitmap.widthPx + x) * 4;
      const c = isBlack ? 18 : 255;
      rgba[outIdx] = c;
      rgba[outIdx + 1] = c;
      rgba[outIdx + 2] = c;
      rgba[outIdx + 3] = 255;
    }
  }
  return rgba;
}

/**
 * Encodes a 1-bit MSB-first bitmap into ESC/POS GS v 0 raster bit image bytes.
 * Header format: 1D 76 30 m xL xH yL yH [bitmap data]
 */
export function encodeGsV0(bitmap: MonoBitmap): Uint8Array {
  const xL = bitmap.widthBytes & 0xff;
  const xH = (bitmap.widthBytes >> 8) & 0xff;
  const yL = bitmap.heightPx & 0xff;
  const yH = (bitmap.heightPx >> 8) & 0xff;

  const out = new Uint8Array(8 + bitmap.data.length);
  out[0] = 0x1d;
  out[1] = 0x76;
  out[2] = 0x30;
  out[3] = 0x00; // Normal mode (203 DPI 1:1)
  out[4] = xL;
  out[5] = xH;
  out[6] = yL;
  out[7] = yH;
  out.set(bitmap.data, 8);
  return out;
}
