export type DocumentMode = 'receipt' | 'label';
export type PaperWidthMm = 58 | 80;
export type FontType = 'A' | 'B';
export type AlignType = 'left' | 'center' | 'right';
export type TextSize = '1x1' | '2x1' | '1x2' | '2x2';
export type DitherMethod = 'floyd-steinberg' | 'atkinson' | 'threshold';
export type BarcodeFormat = 'CODE128' | 'EAN13' | 'CODE39';
export type QrEcc = 'L' | 'M' | 'Q' | 'H';
export type QrRenderMode = 'native' | 'raster';
export type CutMode = 'partial' | 'full' | 'none';
export type DividerChar = '-' | '=' | '*' | '.' | ' ';
export type ItemsLayout = 'two-line' | 'single-line';
export type DiscountType = 'fixed' | 'percent';

export interface PaperConfig {
  widthMm: PaperWidthMm;
  printableWidthMm: 48 | 72;
  dpi: 203;
  font: FontType;
  columns: number;
}

export interface CurrencyConfig {
  symbol: string;
  locale: string;
  decimals: number;
  position: 'prefix' | 'suffix';
}

export interface LogoBlock {
  id: string;
  type: 'logo';
  enabled: boolean;
  label?: string;
  src: string;
  dither: DitherMethod;
  threshold: number;
  widthPx: number;
  invert: boolean;
  align: AlignType;
}

export interface TextBlock {
  id: string;
  type: 'text';
  enabled: boolean;
  label?: string;
  content: string;
  align: AlignType;
  bold: boolean;
  underline: boolean;
  invert: boolean;
  size: TextSize;
  font?: FontType;
}

export interface KvRow {
  id: string;
  left: string;
  right: string;
  bold?: boolean;
}

export interface KvBlock {
  id: string;
  type: 'kv';
  enabled: boolean;
  label?: string;
  rows: KvRow[];
  font?: FontType;
}

export interface DividerBlock {
  id: string;
  type: 'divider';
  enabled: boolean;
  label?: string;
  char: DividerChar;
  blankLines?: number;
}

export interface LineItem {
  id: string;
  name: string;
  qty: number;
  unit?: string;
  price: number;
  discount?: number;
  note?: string;
}

export interface ItemsBlock {
  id: string;
  type: 'items';
  enabled: boolean;
  label?: string;
  layout: ItemsLayout;
  showHeader: boolean;
  items: LineItem[];
}

export interface TotalsBlock {
  id: string;
  type: 'totals';
  enabled: boolean;
  label?: string;
  discount: number;
  discountType: DiscountType;
  serviceChargeRate: number;
  taxRate: number;
  taxLabel: string;
  taxInclusive: boolean;
  serviceBeforeTax: boolean;
  roundingStep: number;
  showSubtotal: boolean;
  paid: number;
  paymentLabel: string;
  showChange: boolean;
}

export interface QrBlock {
  id: string;
  type: 'qr';
  enabled: boolean;
  label?: string;
  value: string;
  size: number;
  ecc: QrEcc;
  align: AlignType;
  renderMode: QrRenderMode;
  caption?: string;
}

export interface BarcodeBlock {
  id: string;
  type: 'barcode';
  enabled: boolean;
  label?: string;
  value: string;
  format: BarcodeFormat;
  height: number;
  moduleWidth: number;
  showHri: boolean;
  align: AlignType;
}

export interface CutBlock {
  id: string;
  type: 'cut';
  enabled: boolean;
  label?: string;
  footerMessage?: string;
  footerAlign?: AlignType;
  feedLines: number;
  cutMode: CutMode;
}

export type ReceiptBlock =
  | LogoBlock
  | TextBlock
  | KvBlock
  | DividerBlock
  | ItemsBlock
  | TotalsBlock
  | QrBlock
  | BarcodeBlock
  | CutBlock;

export type LabelElementType = 'header' | 'field' | 'barcode' | 'qr' | 'divider';

export interface LabelElement {
  id: string;
  type: LabelElementType;
  enabled: boolean;
  colSpan: 1 | 2;
  label?: string;
  value: string;
  align?: AlignType;
  bold?: boolean;
  fontSizeMm?: number;
  barcodeFormat?: BarcodeFormat;
  showHri?: boolean;
  heightMm?: number;
  ecc?: QrEcc;
}

export interface LabelConfig {
  widthMm: number;
  heightMm: number;
  gapMm: number;
  paddingMm: number;
  dpi: 203 | 300;
  showBorder: boolean;
  elements: LabelElement[];
  batchCsv: string;
  copiesPerRow: number;
}

export interface ThermalDocument {
  version: 1;
  id: string;
  name: string;
  mode: DocumentMode;
  paper: PaperConfig;
  currency: CurrencyConfig;
  variables: Record<string, string>;
  blocks: ReceiptBlock[];
  label: LabelConfig;
}

export interface MonoBitmap {
  widthPx: number;
  heightPx: number;
  widthBytes: number;
  /** MSB-first packed bitmap: 1 = black thermal dot, 0 = white paper */
  data: Uint8Array;
}

export interface LayoutWarning {
  blockId: string;
  code: 'NON_ASCII' | 'BARCODE_INVALID' | 'OVERFLOW' | 'BUFFER_LARGE';
  message: string;
  chars?: string[];
}

export function getPaperColumns(widthMm: PaperWidthMm, font: FontType): number {
  if (widthMm === 80) {
    return font === 'B' ? 64 : 48;
  }
  return font === 'B' ? 42 : 32;
}

export function getPaperEffectiveWidthPx(widthMm: PaperWidthMm): 384 | 576 {
  return widthMm === 80 ? 576 : 384;
}

export function getPaperPrintableWidthMm(widthMm: PaperWidthMm): 48 | 72 {
  return widthMm === 80 ? 72 : 48;
}

export function makeBlockId(prefix = 'blk'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}
