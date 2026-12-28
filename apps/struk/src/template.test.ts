import { describe, expect, it } from 'vitest';
import { encodeEscPos } from '@thermal-studio/core';
import { bacaAngka, buatDokumen, hitung, susunBaris, TEMPLATES, type TemplateId, type Transaksi } from './template';

const usaha = { nama: 'Nama Usaha', alamat: 'Jl. Contoh No. 1', telepon: '0800', footer: 'Terima kasih', logo: '' };
const trx: Transaksi = {
  nomor: '20261228-001', waktu: '28/12/2026 08.15', kolom: { kasir: 'Ani', pelanggan: 'Budi', catatan: 'Garansi 7 hari' },
  items: [
    { id: 'a', name: 'Barang dengan nama yang cukup panjang sekali', qty: 1.5, unit: 'kg', price: 1250000 },
    { id: 'b', name: 'Barang B', qty: 2, price: 5000 },
  ],
  diskon: 5000, servis: 0, pajak: 10, metode: 'Tunai', bayar: 2100000,
};
const isi = (tpl: TemplateId, kertas: 58 | 80, t = trx, salinan = false) =>
  susunBaris(buatDokumen(usaha, { kertas, template: tpl, potong: true }, t, salinan))
    .flatMap((b) => (b.jenis === 'teks' ? [b] : []));

describe('template struk', () => {
  for (const tpl of Object.keys(TEMPLATES) as TemplateId[]) {
    for (const kertas of [58, 80] as const) {
      it(`${tpl} ${kertas} mm muat di kolom dan sama dengan byte ESC/POS`, () => {
        const cols = kertas === 80 ? 48 : 32;
        const baris = isi(tpl, kertas);
        for (const b of baris) expect(b.teks.length).toBeLessThanOrEqual(b.size === '2x2' ? cols / 2 : cols);
        const doc = buatDokumen(usaha, { kertas, template: tpl, potong: true }, trx);
        const raw = Buffer.from(encodeEscPos(doc).bytes).toString('latin1');
        for (const b of baris) expect(raw).toContain(b.teks);
      });
    }
  }
  it('menghitung total dan kembalian', () => {
    const r = hitung(trx);
    expect(r.subtotal).toBe(1885000);
    expect(r.grandTotal).toBe(2068000);
    expect(r.change).toBe(32000);
  });
  it('kurang bayar tidak mencetak kembalian', () => {
    const s = isi('jasa', 58, { ...trx, bayar: 1000000 }).map((b) => b.teks).join('\n');
    expect(s).toMatch(/Belum dibayar\s+Rp 1\.068\.000/);
    expect(s).not.toContain('Kembali');
  });
  it('struk BBM dari nominal: liter dibulatkan di kertas, total tetap', () => {
    const t = { ...trx, kolom: { pompa: '2', kendaraan: 'DN 1 AB' }, items: [{ id: 'x', name: 'Bensin', qty: 20000 / 13000, unit: 'liter', price: 13000 }], diskon: 0, pajak: 0, bayar: 20000 };
    const s = isi('bbm', 58, t).map((b) => b.teks).join('\n');
    expect(s).toContain('1,54 liter x Rp 13.000');
    expect(s).toMatch(/TOTAL\s+Rp 20\.000/);
    expect(s).toMatch(/Pompa\s+2/);
  });
  it('cetak ulang ditandai salinan', () => {
    expect(isi('toko', 58, trx, true).some((b) => b.teks.includes('SALINAN'))).toBe(true);
    expect(isi('toko', 58).some((b) => b.teks.includes('SALINAN'))).toBe(false);
  });
  it('membaca angka format Indonesia', () => {
    expect(bacaAngka('1.250.000')).toBe(1250000);
    expect(bacaAngka('1,5')).toBe(1.5);
    expect(bacaAngka('')).toBe(0);
  });
});
