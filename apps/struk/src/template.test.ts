import { describe, expect, it } from 'vitest';
import { tataLogo, bacaAngka, blangko, FORMAT_IDS, identitasResmi, keEscPos, periksa, susunStruk, type FormatId, type Kertas, type Setelan, type Transaksi, type Usaha } from './template';

const usaha: Usaha = { nama: 'POM MINI', alamat: 'JL. CONTOH\nPALU', telepon: '0800', logo: '' };
const trx: Transaksi = {
  nomor: '11', waktu: new Date(2025, 7, 14, 0, 47, 14).getTime(), dicetak: new Date(2025, 7, 14, 0, 48).getTime(), shift: '3', pompa: '2', selang: '1', operator: 'SITI',
  jenis: 'BENSIN', harga: 10000, liter: 1.5, total: 15000, bayar: 20000, plat: 'L1234WR', odometer: '098765432',
};
const set = (format: FormatId, kertas: Kertas = 58): Setelan => ({ format, kertas, potong: false });
const isi = (f: FormatId, t = trx, k: Kertas = 58, salinan = false) =>
  susunStruk(usaha, set(f, k), t, salinan).baris.flatMap((b) => (b.jenis === 'teks' ? [b.isi.map((p) => p.teks).join('')] : []));

describe('sembilan format', () => {
  const besar: Transaksi = { ...trx, waktu: new Date(2026, 8, 13, 23, 59, 59).getTime(), nomor: '123456', dicetak: new Date(2026, 8, 15).getTime(), harga: 123456, liter: 1234.56, total: 152413839, bayar: 200000000 };
  for (const f of FORMAT_IDS) for (const k of [58, 80] as const) {
    it(`format ${f}, ${k} mm muat dan sama dengan byte ESC/POS`, () => {
      for (const t of [trx, besar]) {
        const s = susunStruk(usaha, set(f, k), t);
        const raw = Buffer.from(keEscPos(s, true)).toString('latin1');
        for (const b of s.baris) {
          if (b.jenis === 'garis') expect(b.kolom * s.lebarSel).toBeLessThanOrEqual(s.lebar);
          if (b.jenis !== 'teks') continue;
          expect(b.isi.reduce((n, p) => n + p.teks.length * (p.ukuran === '2x2' ? 2 : 1), 0)).toBeLessThanOrEqual(s.kolom);
          for (const p of b.isi) expect(raw).toContain(p.teks);
        }
      }
    });
  }
  it('format 1', () => {
    const s = isi(1);
    expect(s).toContain('Kamis, 14 Agustus 2025 0:47:14');
    expect(s).toContain('Harga/liter  : Rp.     10,000');
    expect(s).toContain('Nomor Polisi : L1234WR');
  });
  it('format 2 dan 3', () => {
    for (const f of [2, 3] as const) {
      const s = isi(f);
      expect(s).toContain('Shift: 3     No. Trans: 11');
      expect(s).toContain('Waktu: 14/08/2025 0:47:14');
      expect(s).toContain(` ${'-'.repeat(30)}`);
      expect(s).toContain('Volume     : (L) 1.5');
      expect(s).toContain('-5,000'.padStart(32));
      expect(s.some((l) => l.startsWith('Odo/No. HP'))).toBe(f === 2);
    }
  });
  it('format 4', () => {
    expect(isi(4)).toContain('Waktu       : 2025-08-14 00:47:14');
    expect(isi(4, trx, 80)).toContain('Rp. 5,000'.padStart(48));
  });
  it('format 5', () => expect(isi(5)).toContain(`Amount(Rp.)${'15000'.padStart(21)}`));
  it('format 6 dan 7', () => {
    expect(isi(6)).toContain('Volume      : 1.50 liter');
    expect(isi(6)).toContain('CHANGE');
    expect(isi(7)).not.toContain('CHANGE');
    expect(isi(7)).toContain('Dibayar Konsumen   : 15,000');
  });
  it('format 8', () => expect(isi(8)).toContain('Total   : 15.000'));
  it('format 9', () => expect(isi(9)).toContain(`Total         : Rp.${'15.000'.padStart(13)}`));
  it('salinan hanya pada cetak ulang', () => {
    for (const f of FORMAT_IDS) {
      expect(isi(f, trx, 58, true)).toContain('*** SALINAN ***');
      expect(isi(f)).not.toContain('*** SALINAN ***');
    }
  });
});

it('menolak identitas SPBU resmi', () => {
  for (const nama of ['PERTAMINA', 'SPBU Palu', 'POM 74.941.02']) expect(identitasResmi({ ...usaha, nama })).toBe(true);
  for (const nama of ['POM MINI', 'SPBU Mini Pak Ali']) expect(identitasResmi({ ...usaha, nama })).toBe(false);
});
it('struk menyusul memuat waktu cetak, struk langsung tidak', () => {
  const susul = { ...trx, dicetak: new Date(2025, 7, 20, 9, 5).getTime() };
  for (const f of FORMAT_IDS) {
    expect(isi(f, susul)).toContain('Dicetak 20/08/2025 09:05');
    expect(isi(f).some((l) => l.startsWith('Dicetak'))).toBe(false);
  }
});
it('semua kolom boleh kosong dan tercetak kosong', () => {
  const u: Usaha = { nama: '', alamat: '', telepon: '', logo: '' };
  const t: Transaksi = { nomor: '', waktu: 0, dicetak: Date.now(), shift: '', pompa: '', selang: '', operator: '', jenis: '', harga: 0, liter: 0, total: 0, bayar: 0, plat: '', odometer: '' };
  expect(blangko(t)).toBe(true);
  expect(blangko(trx)).toBe(false);
  for (const f of FORMAT_IDS) {
    expect(periksa(u, set(f), t)).toBe('');
    const s = susunStruk(u, set(f), t);
    const teks = s.baris.flatMap((b) => (b.jenis === 'teks' ? [b.isi.map((p) => p.teks).join('')] : [])).join('\n');
    expect(teks).not.toMatch(/\d|NaN|undefined/);
    expect(keEscPos(s, false).length).toBeGreaterThan(50);
  }
});
it('waktu penjualan tidak boleh di masa depan', () => {
  expect(periksa(usaha, set(1), { ...trx, waktu: trx.dicetak + 3_600_000 })).toContain('lewat dari sekarang');
});
it('tulisan penutup bisa diganti dan dikosongkan di semua format', () => {
  const baris = (f: FormatId, penutup?: string) => susunStruk({ ...usaha, penutup }, set(f), trx).baris
    .flatMap((b) => (b.jenis === 'teks' ? [b.isi.map((p) => p.teks).join('')] : [])).join('\n');
  for (const f of FORMAT_IDS) {
    expect(baris(f)).toContain('TERIMA KASIH');
    expect(baris(f, 'Hati-hati di jalan\nDatang lagi')).toMatch(/Hati-hati di jalan\nDatang lagi$/);
    expect(baris(f, 'Hati-hati')).not.toContain('TERIMA KASIH');
    expect(baris(f, '')).not.toContain('TERIMA KASIH');
  }
});
it('memeriksa isian', () => {
  expect(periksa(usaha, set(2), trx)).toBe('');
  expect(periksa(usaha, set(2), { ...trx, bayar: 10000 })).toContain('kurang Rp 5.000');
  expect(periksa(usaha, set(1), { ...trx, bayar: 10000 })).toBe('');
});
it('membaca angka format Indonesia', () => {
  expect(bacaAngka('1.250.000')).toBe(1250000);
  expect(bacaAngka('1,5')).toBe(1.5);
  expect(bacaAngka('')).toBe(0);
});

describe('tata letak logo', () => {
  it('bawaan mengikuti format', () => {
    expect(tataLogo(usaha, 384, 200, 100, 'center')).toEqual({ x: 112, w: 160, h: 80 });
    expect(tataLogo(usaha, 576, 200, 100, 'left')).toEqual({ x: 0, w: 240, h: 120 });
  });
  it('ukuran dan letak bisa diatur tanpa keluar kertas', () => {
    const u = (logoUkuran: number, logoPosisi: number) => tataLogo({ ...usaha, logoUkuran, logoPosisi }, 384, 200, 100, 'left');
    expect(u(50, 100)).toEqual({ x: 192, w: 192, h: 96 });
    expect(u(100, 100)).toEqual({ x: 0, w: 384, h: 192 });
    expect(u(999, -5)).toEqual({ x: 0, w: 384, h: 192 });
  });
  it('logo tinggi tetap sebanding', () => {
    expect(tataLogo({ ...usaha, logoUkuran: 100 }, 384, 100, 300, 'left')).toEqual({ x: 0, w: 192, h: 576 });
  });
  it('logo di atas 240 baris dikirim bertahap', () => {
    const logo = { widthPx: 8, heightPx: 500, widthBytes: 1, data: new Uint8Array(500).fill(1) };
    const s = { baris: [{ jenis: 'logo' as const, rata: 'center' as const }], kolom: 32, font: 'A' as const, lebarSel: 12, lebar: 384 };
    const b = keEscPos(s, false, logo);
    const tinggi = [...b.keys()].filter((i) => b[i] === 0x1d && b[i + 1] === 0x76).map((i) => b[i + 6]! + b[i + 7]! * 256);
    expect(tinggi).toEqual([240, 240, 20]);
  });
});
