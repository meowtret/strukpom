import {
  calculateTotals, formatItemsBlock, formatKeyValueRow, formatTotalsBlock, getEffectiveColumns,
  getPaperColumns, normalizeDocument, wrapText,
  type AlignType, type ItemsBlock, type LineItem, type ReceiptBlock, type TextSize,
  type ThermalDocument, type TotalsBlock, type TotalsResult,
} from '@thermal-studio/core';

export type TemplateId = 'toko' | 'bbm' | 'kafe' | 'jasa' | 'ringkas';

export const TEMPLATES: Record<TemplateId, { nama: string; ket: string; kolom: Array<[string, string]> }> = {
  toko: { nama: 'Toko', ket: 'Warung, kios, eceran', kolom: [['kasir', 'Kasir']] },
  bbm: { nama: 'BBM', ket: 'Liter, pompa, kendaraan', kolom: [['kasir', 'Operator'], ['pompa', 'Pompa'], ['kendaraan', 'No. kendaraan']] },
  kafe: { nama: 'Kafe', ket: 'Meja, servis, pajak', kolom: [['kasir', 'Kasir'], ['meja', 'Meja']] },
  jasa: { nama: 'Jasa', ket: 'Pelanggan, catatan', kolom: [['pelanggan', 'Pelanggan'], ['kasir', 'Petugas'], ['catatan', 'Catatan']] },
  ringkas: { nama: 'Ringkas', ket: 'Hemat kertas', kolom: [] },
};

export interface Usaha { nama: string; alamat: string; telepon: string; footer: string; logo: string }
export interface Setelan { kertas: 58 | 80; template: TemplateId; potong: boolean }
export interface Transaksi {
  nomor: string;
  waktu: string;
  kolom: Record<string, string>;
  items: LineItem[];
  diskon: number;
  servis: number;
  pajak: number;
  metode: string;
  bayar: number;
}

export function hitung(t: Transaksi): TotalsResult {
  return calculateTotals([itemsBlock(t, 58)], totalsBlock(t));
}

function itemsBlock(t: Transaksi, kertas: 58 | 80): ItemsBlock {
  return {
    id: 'items', type: 'items', enabled: true, showHeader: kertas === 80,
    layout: 'two-line', items: t.items,
  };
}

function totalsBlock(t: Transaksi): TotalsBlock {
  return {
    id: 'totals', type: 'totals', enabled: true, discount: t.diskon, discountType: 'fixed',
    serviceChargeRate: t.servis, taxRate: t.pajak, taxLabel: 'Pajak', taxInclusive: false,
    serviceBeforeTax: true, roundingStep: 0, showSubtotal: t.diskon > 0 || t.servis > 0 || t.pajak > 0,
    paid: t.bayar, paymentLabel: t.metode, showChange: true,
  };
}

export function buatDokumen(usaha: Usaha, setelan: Setelan, t: Transaksi, salinan = false): ThermalDocument {
  const ringkas = setelan.template === 'ringkas';
  const blocks: ReceiptBlock[] = [];
  const teks = (id: string, content: string, align: AlignType, bold = false, size: TextSize = '1x1') => {
    if (content.trim()) {
      blocks.push({ id, type: 'text', enabled: true, content, align, bold, size, underline: false, invert: false });
    }
  };
  const garis = (id: string, char: '-' | '=' = '-') => blocks.push({ id, type: 'divider', enabled: true, char });

  if (usaha.logo && !ringkas) {
    blocks.push({
      id: 'logo', type: 'logo', enabled: true, src: usaha.logo, dither: 'floyd-steinberg',
      threshold: 128, widthPx: setelan.kertas === 80 ? 240 : 160, invert: false, align: 'center',
    });
  }
  teks('nama', usaha.nama, 'center', true, ringkas ? '1x1' : '2x2');
  if (!ringkas) {
    teks('alamat', usaha.alamat, 'center');
    teks('telepon', usaha.telepon && `Telp. ${usaha.telepon}`, 'center');
  }
  if (salinan) teks('salinan', '*** SALINAN ***', 'center', true);
  garis('g1');

  const info: Array<[string, string]> = ringkas
    ? [[t.nomor, t.waktu]]
    : [['No.', t.nomor], ['Waktu', t.waktu]];
  for (const [kunci, label] of TEMPLATES[setelan.template].kolom) {
    const isi = t.kolom[kunci]?.trim();
    if (isi && kunci !== 'catatan') info.push([label, isi]);
  }
  blocks.push({
    id: 'info', type: 'kv', enabled: true,
    rows: info.map(([left, right], i) => ({ id: `i${i}`, left, right })),
  });
  garis('g2');
  blocks.push(itemsBlock(t, setelan.kertas));
  const total = totalsBlock(t);
  if (total.showSubtotal) garis('g3');
  const kurang = hitung(t).grandTotal - t.bayar;
  const kurangBayar = t.bayar > 0 && kurang > 0;
  blocks.push({ ...total, showChange: !kurangBayar && t.metode === 'Tunai' });
  if (kurangBayar) {
    blocks.push({
      id: 'kurang', type: 'kv', enabled: true,
      rows: [{ id: 'k', left: 'Belum dibayar', right: rupiah(kurang), bold: true }],
    });
  }
  if (setelan.template === 'jasa' && t.kolom.catatan?.trim()) {
    garis('g4');
    teks('catatan', `Catatan: ${t.kolom.catatan}`, 'left');
  }
  if (usaha.footer.trim()) garis('g5');
  blocks.push({
    id: 'cut', type: 'cut', enabled: true, footerMessage: usaha.footer, footerAlign: 'center',
    feedLines: ringkas ? 2 : 3, cutMode: setelan.potong ? 'partial' : 'none',
  });

  return normalizeDocument({
    id: 'struk', name: `Struk ${t.nomor}`, mode: 'receipt', blocks,
    paper: { widthMm: setelan.kertas, printableWidthMm: setelan.kertas === 80 ? 72 : 48, dpi: 203, font: 'A', columns: 32 },
  });
}

export function rupiah(n: number): string {
  return `${n < 0 ? '-' : ''}Rp ${new Intl.NumberFormat('id-ID').format(Math.abs(Math.round(n)))}`;
}

export type Baris =
  | { jenis: 'teks'; teks: string; align: AlignType; bold: boolean; size: TextSize }
  | { jenis: 'logo' }
  | { jenis: 'spasi'; jumlah: number };

/** Baris yang sama dengan keluaran ESC/POS; dipakai untuk pratinjau, gambar, dan cetak sistem. */
export function susunBaris(doc: ThermalDocument): Baris[] {
  const cols = getPaperColumns(doc.paper.widthMm, 'A');
  const out: Baris[] = [];
  const add = (teks: string, bold = false, align: AlignType = 'left', size: TextSize = '1x1') =>
    out.push({ jenis: 'teks', teks, bold, align, size });
  for (const b of doc.blocks) {
    if (b.type === 'logo') out.push({ jenis: 'logo' });
    if (b.type === 'text') {
      wrapText(b.content, getEffectiveColumns(cols, b.size)).forEach((l) => add(l, b.bold, b.align, b.size));
    }
    if (b.type === 'kv') b.rows.forEach((r) => formatKeyValueRow(r.left, r.right, cols).forEach((l) => add(l, r.bold)));
    if (b.type === 'divider') add(b.char.repeat(cols));
    if (b.type === 'items') formatItemsBlock(b, cols, doc.currency).forEach((l) => add(l.text, l.bold));
    if (b.type === 'totals') {
      const items = doc.blocks.filter((x): x is ItemsBlock => x.type === 'items');
      formatTotalsBlock(calculateTotals(items, b), b, cols, doc.currency).forEach((l) => add(l.text, l.bold));
    }
    if (b.type === 'cut') {
      if (b.footerMessage?.trim()) wrapText(b.footerMessage, cols).forEach((l) => add(l, false, 'center'));
      out.push({ jenis: 'spasi', jumlah: b.feedLines });
    }
  }
  return out;
}

export function bacaAngka(s: string): number {
  const n = Number(s.replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) ? n : 0;
}
