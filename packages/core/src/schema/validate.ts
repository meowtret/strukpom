import type {
  CurrencyConfig,
  LabelConfig,
  LabelElement,
  PaperConfig,
  PaperWidthMm,
  ReceiptBlock,
  ThermalDocument,
} from './types.js';
import {
  getPaperColumns,
  getPaperPrintableWidthMm,
  makeBlockId,
} from './types.js';
import { alignWidthToByte } from '../raster/dither.js';

export type ValidationResult =
  | { ok: true; document: ThermalDocument }
  | { ok: false; errors: string[] };

const VALID_BLOCK_TYPES = new Set<string>([
  'logo',
  'text',
  'kv',
  'divider',
  'items',
  'totals',
  'qr',
  'barcode',
  'cut',
]);

const VALID_LABEL_TYPES = new Set<string>([
  'header',
  'field',
  'barcode',
  'qr',
  'divider',
]);

const DEFAULT_CURRENCY: CurrencyConfig = {
  symbol: 'Rp',
  locale: 'id-ID',
  decimals: 0,
  position: 'prefix',
};

const DEFAULT_LABEL: LabelConfig = {
  widthMm: 70,
  heightMm: 40,
  gapMm: 2,
  paddingMm: 2.5,
  dpi: 203,
  showBorder: true,
  elements: [],
  batchCsv: '',
  copiesPerRow: 1,
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, num));
}

function normalizePaper(raw: unknown): PaperConfig {
  const obj = isObject(raw) ? raw : {};
  const widthMm: PaperWidthMm = obj.widthMm === 80 ? 80 : 58;
  const font = obj.font === 'B' ? 'B' : 'A';
  return {
    widthMm,
    printableWidthMm: getPaperPrintableWidthMm(widthMm),
    dpi: 203,
    font,
    columns: getPaperColumns(widthMm, font),
  };
}

function normalizeCurrency(raw: unknown): CurrencyConfig {
  const obj = isObject(raw) ? raw : {};
  return {
    symbol: typeof obj.symbol === 'string' && obj.symbol.trim() ? obj.symbol : DEFAULT_CURRENCY.symbol,
    locale: typeof obj.locale === 'string' && obj.locale.trim() ? obj.locale : DEFAULT_CURRENCY.locale,
    decimals: Math.round(clampNumber(obj.decimals, DEFAULT_CURRENCY.decimals, 0, 4)),
    position: obj.position === 'suffix' ? 'suffix' : 'prefix',
  };
}

function normalizeBlock(raw: Record<string, unknown>, widthMm: PaperWidthMm): ReceiptBlock {
  const id = typeof raw.id === 'string' && raw.id ? raw.id : makeBlockId(String(raw.type || 'blk'));
  const enabled = typeof raw.enabled === 'boolean' ? raw.enabled : true;
  const label = typeof raw.label === 'string' ? raw.label : undefined;
  const maxPx = widthMm === 80 ? 576 : 384;

  switch (raw.type) {
    case 'logo':
      return {
        id,
        type: 'logo',
        enabled,
        label,
        src: typeof raw.src === 'string' ? raw.src : '',
        dither:
          raw.dither === 'threshold' || raw.dither === 'atkinson' || raw.dither === 'floyd-steinberg'
            ? raw.dither
            : 'floyd-steinberg',
        threshold: Math.round(clampNumber(raw.threshold, 128, 0, 255)),
        widthPx: alignWidthToByte(clampNumber(raw.widthPx, 200, 32, maxPx), maxPx),
        invert: Boolean(raw.invert),
        align: raw.align === 'left' || raw.align === 'right' ? raw.align : 'center',
      };
    case 'text':
      return {
        id,
        type: 'text',
        enabled,
        label,
        content: typeof raw.content === 'string' ? raw.content : '',
        align: raw.align === 'center' || raw.align === 'right' ? raw.align : 'left',
        bold: Boolean(raw.bold),
        underline: Boolean(raw.underline),
        invert: Boolean(raw.invert),
        size:
          raw.size === '2x1' || raw.size === '1x2' || raw.size === '2x2' ? raw.size : '1x1',
        font: raw.font === 'A' || raw.font === 'B' ? raw.font : undefined,
      };
    case 'kv':
      return {
        id,
        type: 'kv',
        enabled,
        label,
        font: raw.font === 'A' || raw.font === 'B' ? raw.font : undefined,
        rows: Array.isArray(raw.rows)
          ? raw.rows
              .filter(isObject)
              .map((row) => ({
                id: typeof row.id === 'string' && row.id ? row.id : makeBlockId('kv'),
                left: typeof row.left === 'string' ? row.left : '',
                right: typeof row.right === 'string' ? row.right : '',
                bold: Boolean(row.bold),
              }))
          : [],
      };
    case 'divider':
      return {
        id,
        type: 'divider',
        enabled,
        label,
        char:
          raw.char === '=' || raw.char === '*' || raw.char === '.' || raw.char === ' '
            ? raw.char
            : '-',
        blankLines: Math.round(clampNumber(raw.blankLines, 0, 0, 5)),
      };
    case 'items':
      return {
        id,
        type: 'items',
        enabled,
        label,
        layout: raw.layout === 'single-line' ? 'single-line' : 'two-line',
        showHeader: typeof raw.showHeader === 'boolean' ? raw.showHeader : true,
        items: Array.isArray(raw.items)
          ? raw.items
              .filter(isObject)
              .map((item) => ({
                id: typeof item.id === 'string' && item.id ? item.id : makeBlockId('item'),
                name: typeof item.name === 'string' ? item.name : 'Item',
                qty: clampNumber(item.qty, 1, 0, 99999),
                unit: typeof item.unit === 'string' ? item.unit : undefined,
                price: clampNumber(item.price, 0, 0, 999999999),
                discount: clampNumber(item.discount, 0, 0, 999999999),
                note: typeof item.note === 'string' ? item.note : undefined,
              }))
          : [],
      };
    case 'totals':
      return {
        id,
        type: 'totals',
        enabled,
        label,
        discount: clampNumber(raw.discount, 0, 0, 999999999),
        discountType: raw.discountType === 'percent' ? 'percent' : 'fixed',
        serviceChargeRate: clampNumber(raw.serviceChargeRate, 0, 0, 100),
        taxRate: clampNumber(raw.taxRate, 0, 0, 100),
        taxLabel: typeof raw.taxLabel === 'string' && raw.taxLabel ? raw.taxLabel : 'PPN',
        taxInclusive: Boolean(raw.taxInclusive),
        serviceBeforeTax: typeof raw.serviceBeforeTax === 'boolean' ? raw.serviceBeforeTax : true,
        roundingStep: Math.round(clampNumber(raw.roundingStep, 0, 0, 10000)),
        showSubtotal: typeof raw.showSubtotal === 'boolean' ? raw.showSubtotal : true,
        paid: clampNumber(raw.paid, 0, 0, 999999999),
        paymentLabel:
          typeof raw.paymentLabel === 'string' && raw.paymentLabel ? raw.paymentLabel : 'Tunai',
        showChange: typeof raw.showChange === 'boolean' ? raw.showChange : true,
      };
    case 'qr':
      return {
        id,
        type: 'qr',
        enabled,
        label,
        value: typeof raw.value === 'string' ? raw.value : '',
        size: Math.round(clampNumber(raw.size, 5, 2, 8)),
        ecc: raw.ecc === 'L' || raw.ecc === 'Q' || raw.ecc === 'H' ? raw.ecc : 'M',
        align: raw.align === 'left' || raw.align === 'right' ? raw.align : 'center',
        renderMode: raw.renderMode === 'native' ? 'native' : 'raster',
        caption: typeof raw.caption === 'string' ? raw.caption : undefined,
      };
    case 'barcode':
      return {
        id,
        type: 'barcode',
        enabled,
        label,
        value: typeof raw.value === 'string' ? raw.value : '',
        format: raw.format === 'EAN13' || raw.format === 'CODE39' ? raw.format : 'CODE128',
        height: Math.round(clampNumber(raw.height, 64, 24, 160)),
        moduleWidth: Math.round(clampNumber(raw.moduleWidth, 2, 1, 4)),
        showHri: typeof raw.showHri === 'boolean' ? raw.showHri : true,
        align: raw.align === 'left' || raw.align === 'right' ? raw.align : 'center',
      };
    case 'cut':
    default:
      return {
        id,
        type: 'cut',
        enabled,
        label,
        footerMessage: typeof raw.footerMessage === 'string' ? raw.footerMessage : '',
        footerAlign:
          raw.footerAlign === 'left' || raw.footerAlign === 'right' ? raw.footerAlign : 'center',
        feedLines: Math.round(clampNumber(raw.feedLines, 3, 0, 10)),
        cutMode: raw.cutMode === 'full' || raw.cutMode === 'none' ? raw.cutMode : 'partial',
      };
  }
}

function normalizeLabelElement(raw: Record<string, unknown>): LabelElement {
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : makeBlockId('le'),
    type: VALID_LABEL_TYPES.has(String(raw.type))
      ? (raw.type as LabelElement['type'])
      : 'field',
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
    colSpan: raw.colSpan === 1 ? 1 : 2,
    label: typeof raw.label === 'string' ? raw.label : undefined,
    value: typeof raw.value === 'string' ? raw.value : '',
    align: raw.align === 'center' || raw.align === 'right' ? raw.align : 'left',
    bold: Boolean(raw.bold),
    fontSizeMm: clampNumber(raw.fontSizeMm, 2.8, 1.5, 10),
    barcodeFormat:
      raw.barcodeFormat === 'EAN13' || raw.barcodeFormat === 'CODE39'
        ? raw.barcodeFormat
        : 'CODE128',
    showHri: typeof raw.showHri === 'boolean' ? raw.showHri : true,
    heightMm: clampNumber(raw.heightMm, 10, 4, 40),
    ecc: raw.ecc === 'L' || raw.ecc === 'Q' || raw.ecc === 'H' ? raw.ecc : 'M',
  };
}

function normalizeLabelConfig(raw: unknown): LabelConfig {
  const obj = isObject(raw) ? raw : {};
  return {
    widthMm: clampNumber(obj.widthMm, DEFAULT_LABEL.widthMm, 20, 150),
    heightMm: clampNumber(obj.heightMm, DEFAULT_LABEL.heightMm, 15, 200),
    gapMm: clampNumber(obj.gapMm, DEFAULT_LABEL.gapMm, 0, 15),
    paddingMm: clampNumber(obj.paddingMm, DEFAULT_LABEL.paddingMm, 0, 12),
    dpi: obj.dpi === 300 ? 300 : 203,
    showBorder: typeof obj.showBorder === 'boolean' ? obj.showBorder : true,
    elements: Array.isArray(obj.elements)
      ? obj.elements.filter(isObject).map(normalizeLabelElement)
      : [],
    batchCsv: typeof obj.batchCsv === 'string' ? obj.batchCsv : '',
    copiesPerRow: Math.round(clampNumber(obj.copiesPerRow, 1, 1, 99)),
  };
}

export function normalizeDocument(partial: Partial<ThermalDocument>): ThermalDocument {
  const paper = normalizePaper(partial.paper);
  const variables: Record<string, string> = {};
  if (isObject(partial.variables)) {
    for (const [key, val] of Object.entries(partial.variables)) {
      variables[key] = String(val ?? '');
    }
  }
  const blocks = Array.isArray(partial.blocks)
    ? partial.blocks
        .filter((b): b is ReceiptBlock => isObject(b) && VALID_BLOCK_TYPES.has(String(b.type)))
        .map((b) => normalizeBlock(b as unknown as Record<string, unknown>, paper.widthMm))
    : [];

  return {
    version: 1,
    id: typeof partial.id === 'string' && partial.id ? partial.id : makeBlockId('doc'),
    name: typeof partial.name === 'string' && partial.name.trim() ? partial.name.trim() : 'Untitled Thermal Doc',
    mode: partial.mode === 'label' ? 'label' : 'receipt',
    paper,
    currency: normalizeCurrency(partial.currency),
    variables,
    blocks,
    label: normalizeLabelConfig(partial.label),
  };
}

export function validateDocument(input: unknown): ValidationResult {
  const errors: string[] = [];
  if (!isObject(input)) {
    return { ok: false, errors: ['Document must be a JSON object.'] };
  }
  if (input.version !== undefined && input.version !== 1) {
    errors.push(`Unsupported document version: ${String(input.version)} (expected 1).`);
  }
  if (input.mode !== undefined && input.mode !== 'receipt' && input.mode !== 'label') {
    errors.push(`Invalid mode: "${String(input.mode)}" (expected "receipt" or "label").`);
  }
  if (input.blocks !== undefined) {
    if (!Array.isArray(input.blocks)) {
      errors.push('"blocks" must be an array.');
    } else {
      input.blocks.forEach((b, idx) => {
        if (!isObject(b) || !VALID_BLOCK_TYPES.has(String(b.type))) {
          errors.push(`blocks[${idx}] has invalid or missing "type".`);
        }
      });
    }
  }
  if (input.paper !== undefined && isObject(input.paper)) {
    if (input.paper.widthMm !== 58 && input.paper.widthMm !== 80) {
      errors.push(`paper.widthMm must be 58 or 80 (got ${String(input.paper.widthMm)}).`);
    }
  }
  if (input.label !== undefined && isObject(input.label) && input.label.elements !== undefined) {
    if (!Array.isArray(input.label.elements)) {
      errors.push('label.elements must be an array.');
    } else {
      input.label.elements.forEach((el, idx) => {
        if (!isObject(el) || !VALID_LABEL_TYPES.has(String(el.type))) {
          errors.push(`label.elements[${idx}] has invalid or missing "type".`);
        }
      });
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    document: normalizeDocument(input as Partial<ThermalDocument>),
  };
}
