import { encodeGsV0, sanitizeForEscPos, wrapText, type MonoBitmap } from '@thermal-studio/core';

export type FormatId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export type Kertas = 58 | 80;
export type Kolom = 'shift' | 'pompa' | 'selang' | 'operator' | 'bayar' | 'plat' | 'odometer';

export interface Usaha { nama: string; alamat: string; telepon: string; penutup?: string; logo: string;
  /** Lebar logo dalam persen lebar cetak, dan letaknya: 0 paling kiri, 100 paling kanan. Kosong = bawaan. */
  logoUkuran?: number; logoPosisi?: number;
}
export interface Setelan { kertas: Kertas; format: FormatId; potong: boolean }
export interface Transaksi {
  nomor: string;
  waktu: number; // waktu penjualan (milidetik), diisi sendiri; 0 = belum diisi
  dicetak: number; // waktu struk dicetak menurut jam perangkat
  shift: string; pompa: string; selang: string; operator: string;
  jenis: string; harga: number; liter: number; total: number;
  bayar: number; plat: string; odometer: string;
}

export const FORMAT_IDS: FormatId[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Isian yang benar-benar tercetak di tiap format, selain jenis BBM, harga, dan liter. */
export const KOLOM: Record<FormatId, Kolom[]> = {
  1: ['pompa', 'selang', 'operator', 'plat'],
  2: ['shift', 'pompa', 'operator', 'bayar', 'plat', 'odometer'],
  3: ['shift', 'pompa', 'operator', 'bayar', 'plat'],
  4: ['shift', 'pompa', 'operator', 'bayar', 'plat'],
  5: ['pompa', 'plat'],
  6: ['shift', 'pompa', 'operator', 'bayar', 'odometer'],
  7: ['shift', 'pompa', 'operator', 'bayar', 'plat'],
  8: ['pompa', 'selang', 'plat', 'odometer'],
  9: ['pompa', 'selang', 'operator'],
};
export const PAKAI_LOGO: Record<FormatId, boolean> = { 1: true, 2: true, 3: true, 4: true, 5: false, 6: true, 7: true, 8: false, 9: true };
export const PAKAI_TELEPON: Record<FormatId, boolean> = { 1: false, 2: false, 3: false, 4: false, 5: false, 6: false, 7: false, 8: true, 9: true };

/** Tulisan penutup bawaan, dipakai selama pengguna belum mengubahnya. */
export const penutupBawaan = (f: FormatId): string =>
  f === 8 ? 'TERIMA KASIH\nDAN\nSELAMAT JALAN' : f === 9 ? 'TERIMA KASIH DAN SELAMAT JALAN' : 'TERIMA KASIH\nSAMPAI JUMPA';

type Ukuran = '1x1' | '1x2' | '2x2';
type Rata = 'left' | 'center';
export interface Potongan { teks: string; ukuran: Ukuran }
export type Baris =
  | { jenis: 'teks'; isi: Potongan[]; bold: boolean; rata: Rata }
  | { jenis: 'logo'; rata: Rata }
  | { jenis: 'garis'; kolom: number; tebal: number }
  | { jenis: 'spasi'; jumlah: number };
export interface Struk { baris: Baris[]; kolom: number; font: 'A' | 'B'; lebarSel: number; lebar: number }

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const dua = (n: number) => String(n).padStart(2, '0');

/** Angka gaya 10,000 dan 1.5 */
const koma = (n: number, min = 0) => !n ? '' : new Intl.NumberFormat('en-US', { minimumFractionDigits: min, maximumFractionDigits: 2 }).format(n);
/** Angka gaya 10.000 dan 1,5 */
const titik = (n: number) => !n ? '' : new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(n);
export const rupiah = (n: number) => `Rp ${titik(Math.round(n)) || '0'}`;

export function susunStruk(u: Usaha, s: Setelan, t: Transaksi, salinan = false): Struk {
  const f = s.format;
  // Format 1 dan 4 lebih rapat, jadi memakai huruf kecil (Font B) di kertas 58 mm.
  const font = s.kertas === 58 && (f === 1 || f === 4) ? 'B' : 'A';
  const kolom = s.kertas === 80 ? 48 : font === 'B' ? 42 : 32;
  const baris: Baris[] = [];
  const tulis = (teks: string, o: { ukuran?: Ukuran; bold?: boolean; rata?: Rata } = {}) => {
    const muat = o.ukuran === '2x2' ? kolom / 2 : kolom;
    for (const l of wrapText(teks, muat)) {
      baris.push({ jenis: 'teks', isi: [{ teks: l, ukuran: o.ukuran ?? '1x1' }], bold: o.bold ?? false, rata: o.rata ?? 'left' });
    }
  };
  /** Baris dengan spasi yang sudah diatur; dipakai apa adanya selama muat. */
  const pas = (teks: string, bold = false, ukuran: Ukuran = '1x1') => {
    if (teks.length > kolom) return tulis(teks, { bold, ukuran });
    baris.push({ jenis: 'teks', isi: [{ teks, ukuran }], bold, rata: 'left' });
  };
  const jeda = () => baris.push({ jenis: 'spasi', jumlah: 1 });
  const garis = (sisi = 0) => pas(' '.repeat(sisi) + '-'.repeat(kolom - sisi * 2));
  const label = (nama: string, lebar: number, nilai: string) => pas(`${nama.padEnd(lebar)}: ${nilai}`);
  const kanan = (kiri: string, nilai: string, sampai = kolom, bold = false, ukuran: Ukuran = '1x1') =>
    pas(kiri + nilai.padStart(Math.max(nilai.length + 1, sampai - kiri.length)), bold, ukuran);
  const kop = (rata: Rata, ukuran: Ukuran, bold = false, telp = '') => {
    if (u.logo && PAKAI_LOGO[f]) baris.push({ jenis: 'logo', rata });
    if (u.nama.trim()) tulis(u.nama, { ukuran, bold, rata });
    if (u.alamat.trim()) tulis(u.alamat, { rata });
    if (telp && u.telepon.trim()) tulis(`${telp} ${u.telepon}`, { rata });
    if (salinan) tulis('*** SALINAN ***', { bold: true, rata });
  };
  const penutup = (rata: Rata) => {
    // Struk yang dibuat menyusul memuat dua waktu: waktu penjualan dan waktu cetak.
    if (menyusul(t)) {
      const c = new Date(t.dicetak);
      tulis(`Dicetak ${dua(c.getDate())}/${dua(c.getMonth() + 1)}/${c.getFullYear()} ${dua(c.getHours())}:${dua(c.getMinutes())}`, { rata });
    }
    const teks = u.penutup ?? penutupBawaan(f);
    if (teks.trim()) tulis(teks, { rata });
  };

  const d = new Date(t.waktu);
  const ada = t.waktu > 0;
  const jamPenuh = !ada ? '' : `${dua(d.getHours())}:${dua(d.getMinutes())}:${dua(d.getSeconds())}`;
  const jam = !ada ? '' : `${d.getHours()}:${dua(d.getMinutes())}:${dua(d.getSeconds())}`;
  const tgl = !ada ? '' : `${dua(d.getDate())}/${dua(d.getMonth() + 1)}/${d.getFullYear()}`;
  const tglPanjang = !ada ? '' : `${HARI[d.getDay()]}, ${dua(d.getDate())} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
  const kembali = t.bayar - t.total;
  const no = t.nomor;

  const shiftWaktu = () => {
    pas(`${`Shift: ${t.shift}`.padEnd(13)}No. Trans: ${no}`);
    pas(`Waktu: ${tgl} ${jam}`);
  };
  const tunai = (awalan: string, minus: boolean, denganKembali = true) => {
    if (t.bayar <= 0) return;
    pas('CASH');
    kanan('', `${awalan}${koma(t.bayar)}`);
    if (!denganKembali) return;
    pas('CHANGE');
    kanan('', `${minus && kembali > 0 ? '-' : ''}${awalan}${koma(kembali) || '0'}`);
  };

  if (f === 1) {
    kop('left', '1x2');
    if (ada) tulis(`${tglPanjang} ${jam}`); else jeda();
    baris.push({ jenis: 'garis', kolom: 35, tebal: 2 });
    label('Nomor Pompa', 13, t.pompa);
    label('Nomor Selang', 13, t.selang);
    label('Nomor Nota', 13, no);
    label('Jenis BBM', 13, t.jenis);
    kanan('Liter        :', koma(t.liter), 29);
    kanan('Harga/liter  : Rp.', koma(t.harga), 29);
    kanan('Total        : Rp.', koma(t.total), 29, false, '1x2');
    baris.push({ jenis: 'garis', kolom: 35, tebal: 4 });
    label('Operator', 13, t.operator);
    label('Nomor Polisi', 13, t.plat);
    penutup('left');
  } else if (f === 2 || f === 3) {
    if (f === 2) kop('center', '1x2'); else kop('center', '1x1', true);
    shiftWaktu();
    garis(1);
    label('Pulau/Pompa', 11, t.pompa);
    label('Nama Produk', 11, t.jenis);
    label('Harga/Liter', 11, `Rp. ${koma(t.harga)}`);
    label('Volume', 11, `(L) ${koma(t.liter)}`);
    label('Total Harga', 11, `Rp. ${koma(t.total)}`);
    label('Operator', 11, t.operator);
    garis(1);
    if (t.bayar > 0) { tunai('', true); garis(1); }
    label('No. Plat', 11, t.plat);
    if (f === 2) label('Odo/No. HP', 11, t.odometer);
    garis(1);
    penutup('center');
  } else if (f === 4) {
    kop('center', '1x2');
    label('Shift', 12, t.shift);
    label('No. Trans', 12, no);
    label('Waktu', 12, ada ? `${d.getFullYear()}-${dua(d.getMonth() + 1)}-${dua(d.getDate())} ${jamPenuh}` : '');
    garis();
    label('Pulau/Pompa', 12, t.pompa);
    label('Nama Produk', 12, t.jenis);
    label('Harga/Liter', 12, `Rp. ${koma(t.harga)}`);
    label('Volume', 12, `(L) ${koma(t.liter)}`);
    label('Total Harga', 12, `Rp. ${koma(t.total)}`);
    label('Operator', 12, t.operator);
    garis();
    if (t.bayar > 0) { tunai('Rp. ', false); garis(); }
    label('No. Kend.', 12, t.plat);
    garis();
    penutup('center');
  } else if (f === 5) {
    kop('left', '1x2');
    jeda();
    kanan(tgl, jamPenuh.slice(0, 5));
    pas(`Receipt No.:${no}`);
    jeda();
    kanan('Pump No.', t.pompa);
    kanan('Grade', t.jenis);
    kanan('Volume(L)', koma(t.liter));
    kanan('Unit Price(Rp./L)', t.harga ? String(t.harga) : '');
    kanan('Amount(Rp.)', t.total ? String(t.total) : '', kolom, true);
    jeda();
    kanan('Vehicle No.', t.plat);
    jeda();
    penutup('left');
  } else if (f === 6 || f === 7) {
    if (f === 6) kop('center', '1x2'); else kop('center', '1x1', true);
    shiftWaktu();
    garis();
    label('Pulau/Pompa', 12, t.pompa);
    label('Operator', 12, t.operator);
    label('Jenis BBM', 12, t.jenis);
    label('Volume', 12, t.liter ? `${koma(t.liter, 2)} liter` : '');
    garis();
    pas('Informasi Harga BBM (Rp/Liter)');
    label('Harga Jual', 19, koma(t.harga).padStart(6));
    garis();
    pas('Total Penjualan (Rp)');
    label('Dibayar Konsumen', 19, koma(t.total).padStart(6));
    garis();
    if (t.bayar > 0) { tunai('', true, f === 6); garis(); }
    if (f === 6) label('Odometer', 10, t.odometer); else label('No. Plat', 10, t.plat);
    garis();
    penutup('center');
  } else if (f === 8) {
    kop('left', '2x2', false, 'Tlp.');
    jeda();
    if (ada) tulis(`${tglPanjang} ${jamPenuh}`); else jeda();
    garis();
    label('Nomor Nota', 13, no);
    label('Nomor Pompa', 13, t.pompa);
    label('Nomor Selang', 13, t.selang);
    label('Jenis BBM', 13, t.jenis);
    label('Plat Nomor', 13, t.plat);
    label('Odometer', 13, t.odometer);
    label('Liter', 13, titik(t.liter));
    label('Harga/liter', 13, titik(t.harga));
    const total = titik(t.total);
    baris.push({
      jenis: 'teks', bold: false, rata: 'left',
      isi: [
        { teks: 'Total', ukuran: '2x2' },
        { teks: '   : ', ukuran: '1x1' },
        { teks: total, ukuran: 15 + total.length * 2 <= kolom ? '2x2' : '1x2' },
      ],
    });
    garis();
    penutup('left');
  } else {
    kop('left', '1x2', false, 'TLP.');
    garis();
    if (ada) tulis(`${tglPanjang} ${jamPenuh}`); else jeda();
    garis();
    label('No. Pompa', 14, t.pompa);
    label('No. Selang', 14, t.selang);
    label('No. Nota', 14, no);
    label('Jenis BBM', 14, t.jenis);
    kanan('Harga/liter   : Rp.', titik(t.harga), 32);
    kanan('Liter         : L', titik(t.liter), 32);
    kanan('Total         : Rp.', titik(t.total), 32, false, '1x2');
    garis();
    label('Operator', 14, t.operator);
    garis();
    penutup('center');
  }
  baris.push({ jenis: 'spasi', jumlah: 3 });
  return { baris, kolom, font, lebarSel: font === 'B' ? 9 : 12, lebar: s.kertas === 80 ? 576 : 384 };
}

function garisBitmap(widthPx: number, tebal: number): MonoBitmap {
  const w = Math.floor(widthPx / 8);
  return { widthPx: w * 8, heightPx: tebal, widthBytes: w, data: new Uint8Array(w * tebal).fill(0xff) };
}

/** Ukuran dan letak logo (titik) di kertas selebar `lebar`; perbandingan sisi gambar tidak berubah. */
export function tataLogo(u: Usaha, lebar: number, asliW: number, asliH: number, rata: Rata): { x: number; w: number; h: number } {
  const batas = (n: number, bawah: number, atas: number) => Math.min(atas, Math.max(bawah, n));
  const minta = u.logoUkuran === undefined ? (lebar > 400 ? 240 : 160) : (lebar * batas(u.logoUkuran, 10, 100)) / 100;
  const skala = Math.min(minta / asliW, (lebar * 1.5) / asliH);
  const w = Math.max(1, Math.min(lebar, Math.round(asliW * skala)));
  const h = Math.max(1, Math.round(asliH * skala));
  const posisi = batas(u.logoPosisi ?? (rata === 'center' ? 50 : 0), 0, 100);
  return { x: Math.round(((lebar - w) * posisi) / 100), w, h };
}

/** Logo tinggi dikirim bertahap, karena sebagian printer murah menolak gambar di atas 255 baris. */
function* pitaLogo(l: MonoBitmap): Generator<MonoBitmap> {
  for (let y = 0; y < l.heightPx; y += 240) {
    const n = Math.min(240, l.heightPx - y);
    yield { ...l, heightPx: n, data: l.data.slice(y * l.widthBytes, (y + n) * l.widthBytes) };
  }
}

/** Byte ESC/POS dari susunan baris yang sama dengan pratinjau. */
export function keEscPos(s: Struk, potong: boolean, logo?: MonoBitmap): Uint8Array {
  const o: number[] = [0x1b, 0x40, 0x1b, 0x74, 0x00, 0x1b, 0x4d, s.font === 'B' ? 1 : 0];
  const skala: Record<Ukuran, number> = { '1x1': 0x00, '1x2': 0x01, '2x2': 0x11 };
  for (const b of s.baris) {
    if (b.jenis === 'spasi') o.push(0x1b, 0x64, b.jumlah);
    else if (b.jenis === 'garis') o.push(0x1b, 0x61, 0, ...encodeGsV0(garisBitmap(b.kolom * s.lebarSel, b.tebal)), 0x1b, 0x4a, 8);
    else if (b.jenis === 'logo') {
      if (!logo) continue;
      o.push(0x1b, 0x61, 0); // letak kiri-kanan sudah termasuk di dalam gambar
      for (const pita of pitaLogo(logo)) for (const x of encodeGsV0(pita)) o.push(x);
      o.push(0x0a, 0x1b, 0x61, 0);
    } else {
      o.push(0x1b, 0x61, b.rata === 'center' ? 1 : 0, 0x1b, 0x45, b.bold ? 1 : 0);
      for (const p of b.isi) {
        o.push(0x1d, 0x21, skala[p.ukuran]);
        for (const c of sanitizeForEscPos(p.teks).sanitized) o.push(c.charCodeAt(0));
      }
      o.push(0x0a, 0x1d, 0x21, 0, 0x1b, 0x45, 0, 0x1b, 0x61, 0);
    }
  }
  if (potong) o.push(0x1d, 0x56, 0x01);
  return Uint8Array.from(o);
}

/** Struk ini untuk usaha sendiri, bukan tiruan struk SPBU resmi. */
export function identitasResmi(u: Usaha): boolean {
  const teks = [u.nama, u.alamat, u.penutup ?? ''].join('\n');
  return /pertamina/i.test(teks) || /spbu(?!\s*mini)/i.test(teks) || /\b\d{2}\.\d{3}\.\d{2,3}\b/.test(teks);
}

const TOLERANSI = 15 * 60_000;
export const menyusul = (t: Transaksi): boolean => t.waktu > 0 && t.dicetak - t.waktu > TOLERANSI;

/** Blangko: belum ada data penjualan, jadi boleh dicetak berulang tanpa dicatat. */
export const blangko = (t: Transaksi): boolean => !t.nomor.trim() && !t.waktu && !t.total && !t.liter && !t.bayar;

/** Semua kolom boleh kosong; yang diperiksa hanya isian yang keliru. */
export function periksa(u: Usaha, s: Setelan, t: Transaksi): string {
  if (identitasResmi(u)) return 'Pakai nama usaha sendiri. Nama Pertamina dan nama atau nomor SPBU tidak bisa dicetak.';
  if (t.waktu - t.dicetak > TOLERANSI) return 'Waktu penjualan tidak boleh lewat dari sekarang.';
  if (KOLOM[s.format].includes('bayar') && t.bayar > 0 && t.bayar < t.total) return `Uang diterima kurang ${rupiah(t.total - t.bayar)}.`;
  return '';
}

export function bacaAngka(s: string): number {
  const n = Number(s.replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) ? n : 0;
}
