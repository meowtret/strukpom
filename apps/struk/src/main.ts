import './style.css';
import { ditherRgbaToMonoBitmap, monoBitmapToRgba, type MonoBitmap } from '@thermal-studio/core';
import { openRawBtAndroid, printViaWebUsb } from './hardwarePrint';
import { didukung, pilihPrinter, pulihkanPrinter, strukTes, TidakMenjawab, type JenisPrinter, type Printer } from './printerBluetooth';
import {
  bacaAngka, blangko, FORMAT_IDS, keEscPos, KOLOM, penutupBawaan, PAKAI_LOGO, periksa, rupiah, susunStruk, tataLogo,
  type Kolom, type Setelan, type Transaksi, type Usaha,
} from './template';

declare const __VERSI__: string;
const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;
interface Arsip { usaha: Usaha; setelan: Setelan; trx: Transaksi }

function baca<T>(kunci: string, awal: T): T {
  try { return JSON.parse(localStorage.getItem(`struk:${kunci}`) ?? 'null') ?? awal; } catch { return awal; }
}
function simpan(kunci: string, isi: unknown): boolean {
  try { localStorage.setItem(`struk:${kunci}`, JSON.stringify(isi)); return true; }
  catch { pesan('Data tidak bisa disimpan di browser ini.', true); return false; }
}

const usaha: Usaha & { footer?: string } = baca('usaha', { nama: '', alamat: '', telepon: '', logo: '' });
// Versi lama menyimpan pesan penutup di `footer`; kosong atau 'Terima kasih' berarti bawaan.
if (usaha.footer && usaha.footer !== 'Terima kasih') usaha.penutup ??= usaha.footer;
delete usaha.footer;
const lama = baca<Partial<Setelan>>('setelan', {});
const setelan: Setelan = {
  kertas: lama.kertas === 80 ? 80 : 58,
  format: FORMAT_IDS.find((f) => f === lama.format) ?? 1,
  potong: lama.potong === true,
};
let riwayat: Arsip[] = baca('nota', []);
let trx = transaksiBaru();
let terkunci: Arsip | null = null; // struk yang sudah dicetak; cetak berikutnya adalah salinan
let gambarLogo: HTMLImageElement | undefined;
let logo: MonoBitmap | undefined;
let muatan = 0;

/** Isian yang biasanya sama untuk pembeli berikutnya diingat. */
const TETAP = ['shift', 'pompa', 'selang', 'operator', 'jenis', 'harga'] as const;
function transaksiBaru(): Transaksi {
  return {
    shift: '', pompa: '', selang: '', operator: '', jenis: '', harga: 0,
    ...baca('tetap', {}),
    nomor: '', waktu: 0, dicetak: Date.now(), liter: 0, total: 0, bayar: 0, plat: '', odometer: '',
  };
}

function pesan(teks: string, salah = false): void {
  $('pesan').textContent = teks;
  $('pesan').classList.toggle('salah', salah);
}

function muatGambar(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, gagal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = gagal; i.src = src; });
}
/** Logo beserta ruang kosong di kirinya, jadi pratinjau dan kertas memakai gambar yang sama. */
function siapkanLogo(a: Arsip): MonoBitmap | undefined {
  const s = susunStruk(a.usaha, a.setelan, a.trx);
  const b = s.baris.find((x) => x.jenis === 'logo');
  if (!gambarLogo || b?.jenis !== 'logo') return undefined;
  const { x: kiri, w, h } = tataLogo(a.usaha, s.lebar, gambarLogo.naturalWidth, gambarLogo.naturalHeight, b.rata);
  const c = document.createElement('canvas');
  c.width = Math.ceil((kiri + w) / 8) * 8; c.height = h;
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, h); x.drawImage(gambarLogo, kiri, 0, w, h);
  return ditherRgbaToMonoBitmap(x.getImageData(0, 0, c.width, h).data, c.width, h, { method: 'floyd-steinberg', threshold: 128, invert: false });
}
async function muatLogo(src: string): Promise<void> {
  const nomor = ++muatan;
  const img = src ? await muatGambar(src).catch(() => undefined) : undefined;
  if (nomor === muatan) gambarLogo = img;
}

/** Menggambar struk pada resolusi kepala cetak (384 atau 576 titik). */
function gambar(a: Arsip, salinan: boolean, bmp?: MonoBitmap): HTMLCanvasElement {
  const s = susunStruk(a.usaha, a.setelan, a.trx, salinan);
  const tepi = 24;
  const tinggi = (b: (typeof s.baris)[number]) => {
    if (b.jenis === 'logo') return bmp ? bmp.heightPx + 12 : 0;
    if (b.jenis === 'garis') return b.tebal + 16;
    if (b.jenis === 'spasi') return b.jumlah * 28;
    return b.isi.some((p) => p.ukuran !== '1x1') ? 54 : 28;
  };
  const c = document.createElement('canvas');
  c.width = s.lebar + tepi * 2;
  c.height = tepi + s.baris.reduce((n, b) => n + tinggi(b), 0);
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = '#000'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  let y = tepi;
  for (const b of s.baris) {
    if (b.jenis === 'logo' && bmp) {
      const data = new ImageData(new Uint8ClampedArray(monoBitmapToRgba(bmp)), bmp.widthPx, bmp.heightPx);
      x.putImageData(data, tepi, y);
    } else if (b.jenis === 'garis') {
      x.fillRect(tepi, y + 6, b.kolom * s.lebarSel, b.tebal);
    } else if (b.jenis === 'teks') {
      const lebarSel = (u: string) => s.lebarSel * (u === '2x2' ? 2 : 1);
      const total = b.isi.reduce((n, p) => n + p.teks.length * lebarSel(p.ukuran), 0);
      let px = tepi + (b.rata === 'center' ? (s.lebar - total) / 2 : 0);
      x.font = `${b.bold ? 700 : 400} ${s.lebarSel / 0.6}px "Courier New", "Liberation Mono", monospace`;
      for (const p of b.isi) {
        const lebar = lebarSel(p.ukuran);
        for (const ch of p.teks) {
          x.save();
          x.translate(px + lebar / 2, y + tinggi(b) - 8);
          x.scale(lebar / s.lebarSel, p.ukuran === '1x1' ? 1.15 : 2.1);
          x.fillText(ch, 0, 0);
          x.restore();
          px += lebar;
        }
      }
    }
    y += tinggi(b);
  }
  return c;
}
const teksStruk = (a: Arsip, salinan: boolean) =>
  susunStruk(a.usaha, a.setelan, a.trx, salinan).baris.map((b) => (b.jenis === 'teks' ? b.isi.map((p) => p.teks).join('') : '')).join('\n');

const aktif = (): Arsip => terkunci ?? { usaha, setelan, trx };

function segarkan(): void {
  const a = aktif();
  const salinan = terkunci !== null;
  logo = siapkanLogo(a);
  susunLogo(a);
  const img = $<HTMLImageElement>('pratinjau');
  img.src = gambar(a, salinan, logo).toDataURL();
  img.className = `k${a.setelan.kertas}`;
  img.alt = teksStruk(a, salinan);
  const kembali = KOLOM[a.setelan.format].includes('bayar') ? a.trx.bayar - a.trx.total : 0;
  $('total').textContent = `Total ${rupiah(a.trx.total)}${kembali > 0 ? `, kembali ${rupiah(kembali)}` : ''}`;
  $('nomor').textContent = a.trx.nomor && `Nota ${a.trx.nomor}`;
  $<HTMLFieldSetElement>('f-trx').disabled = salinan;
  $<HTMLFieldSetElement>('f-format').disabled = salinan;
}

const angka = (n: number) => (n ? new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 }).format(n) : '');
const TEKS = ['nomor', 'jenis', 'shift', 'pompa', 'selang', 'operator', 'plat', 'odometer'] as const;
const ANGKA = ['harga', 'total', 'liter', 'bayar'] as const;

/** Nilai untuk input datetime-local, dalam waktu setempat. */
const isiWaktu = (ms: number) => (ms ? new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 19) : '');

function susunForm(): void {
  $('u-penutup').value = usaha.penutup ?? penutupBawaan(setelan.format);
  $('t-waktu').value = isiWaktu(trx.waktu);
  for (const k of TEKS) $(`t-${k}`).value = trx[k];
  for (const k of ANGKA) $(`t-${k}`).value = angka(trx[k]);
  document.querySelectorAll<HTMLElement>('[data-kolom]').forEach((l) => {
    l.hidden = !KOLOM[setelan.format].includes(l.dataset.kolom as Kolom);
  });
}

/** Menyamakan penggeser logo dengan struk yang sedang tampil. */
function susunLogo(a: Arsip): void {
  $('atur-logo').hidden = !gambarLogo;
  if (!gambarLogo) return;
  const pakai = PAKAI_LOGO[a.setelan.format];
  const { lebar, baris } = susunStruk(a.usaha, a.setelan, a.trx);
  const b = baris.find((x) => x.jenis === 'logo');
  const t = tataLogo(a.usaha, lebar, gambarLogo.naturalWidth, gambarLogo.naturalHeight, b?.jenis === 'logo' ? b.rata : 'center');
  const ukuran = a.usaha.logoUkuran ?? Math.round((t.w / lebar) * 100);
  const posisi = a.usaha.logoPosisi ?? (b?.jenis === 'logo' && b.rata === 'left' ? 0 : 50);
  $('l-ukuran').value = String(ukuran); $('l-ukuran').disabled = !pakai;
  $('l-posisi').value = String(posisi); $('l-posisi').disabled = !pakai || t.w >= lebar;
  $('n-ukuran').textContent = `${ukuran}%`;
  $('n-posisi').textContent = posisi === 50 ? 'tengah' : posisi === 0 ? 'kiri' : posisi === 100 ? 'kanan' : `${posisi}%`;
  $<HTMLButtonElement>('logo-bawaan').disabled = a.usaha.logoUkuran === undefined && a.usaha.logoPosisi === undefined;
  const mini = $<HTMLCanvasElement>('logo-mini');
  mini.hidden = !logo;
  if (!logo) return;
  mini.width = lebar; mini.height = logo.heightPx;
  mini.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(monoBitmapToRgba(logo)), logo.widthPx, logo.heightPx), 0, 0);
}

function susunRiwayat(): void {
  const wadah = $('riwayat');
  if (!riwayat.length) { wadah.textContent = 'Belum ada struk yang dicetak.'; return; }
  wadah.replaceChildren(...riwayat.map((a) => {
    const d = document.createElement('div'); d.className = 'riw';
    const s = document.createElement('span'); s.textContent = `Nota ${a.trx.nomor || 'tanpa nomor'}, ${rupiah(a.trx.total)}`;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = 'Buka';
    b.addEventListener('click', () => void buka(a));
    d.append(s, b); return d;
  }));
}
async function buka(a: Arsip): Promise<void> {
  terkunci = a;
  await muatLogo(a.usaha.logo);
  segarkan();
  pesan(`Nota ${a.trx.nomor || 'tanpa nomor'} dibuka. Cetakannya bertanda SALINAN.`);
}

function catat(a: Arsip): void {
  // Logo tidak ikut disalin ke setiap riwayat supaya penyimpanan browser tidak penuh.
  riwayat = [structuredClone({ ...a, usaha: { ...a.usaha, logo: '' } }), ...riwayat].slice(0, 200);
  simpan('nota', riwayat);
  terkunci = structuredClone(a);
  susunRiwayat();
}

const WINDOWS = /Windows/i.test(navigator.userAgent);
function galat(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (e instanceof TidakMenjawab || /failed to open serial port/i.test(m)) {
    return `Printer tidak menjawab. Pastikan printer menyala dan tidak sedang dipakai aplikasi lain${WINDOWS ? ', lalu pilih ulang printer dan coba port COM yang satunya' : ''}.`;
  }
  if (e instanceof DOMException && e.name === 'NotFoundError') return 'Tidak ada printer yang dipilih.';
  if (/not supported/i.test(m)) return 'Browser ini tidak mendukung cara cetak itu. Pakai Chrome atau Edge, atau pilih cara lain.';
  return `Struk gagal dikirim ke printer. Periksa apakah printer menyala, lalu coba lagi. (${m})`;
}

let printer: Printer | null = null;
const DAFTAR = WINDOWS ? 'pengaturan Bluetooth Windows' : 'pengaturan Bluetooth HP';
function tampilPrinter(): void {
  $('p-nama').textContent = printer ? `Dipakai: ${printer.nama}` : 'Belum ada printer yang dipilih.';
  $<HTMLButtonElement>('p-tes').disabled = !printer;
}
async function pilih(jenis: JenisPrinter): Promise<boolean> {
  try {
    const baru = await pilihPrinter(jenis);
    await printer?.putus();
    printer = baru;
    printer.siapkan();
  }
  catch (e) {
    const kosong = e instanceof DOMException && e.name === 'NotFoundError';
    pesanPrinter(!kosong ? galat(e) : jenis === 'pasangan'
      ? WINDOWS
        ? 'Port COM tidak muncul? Tutup semua jendela Chrome, buka lagi, lalu ulangi. Bisa juga coba tombol "Cari printer di sekitar".'
        : `Printer tidak muncul? Pasangkan dulu di ${DAFTAR}, lalu tekan tombol ini lagi.`
      : `Printer tidak muncul? Pasangkan dulu di ${DAFTAR}, lalu pakai tombol "Pilih printer yang sudah dipasangkan".`, true);
    return false;
  }
  simpan('printer', { jenis: printer.jenis, id: printer.id });
  tampilPrinter();
  pesanPrinter('Printer dipilih. Tekan Tes cetak untuk mencobanya.');
  return true;
}
function pesanPrinter(teks: string, salah = false): void {
  $('p-pesan').textContent = teks;
  $('p-pesan').classList.toggle('salah', salah);
}

async function cetak(via: string): Promise<void> {
  if (!terkunci) trx.dicetak = Date.now();
  const a = aktif();
  const salinan = terkunci !== null;
  const salah = periksa(a.usaha, a.setelan, a.trx);
  if (salah) {
    if (salah.includes('nama usaha')) { $<HTMLDetailsElement>('d-usaha').open = true; $('u-nama').focus(); }
    return pesan(salah, true);
  }
  if (via === 'bluetooth' && !printer) {
    $('printer').scrollIntoView({ behavior: 'smooth', block: 'center' });
    pesanPrinter('Pilih printer dulu, lalu tekan Cetak Bluetooth lagi.', true);
    return pesan('Pilih printer Bluetooth dulu.', true);
  }
  const c = gambar(a, salinan, logo);
  const bytes = keEscPos(susunStruk(a.usaha, a.setelan, a.trx, salinan), a.setelan.potong, logo);
  pesan('Mengirim ke printer...');
  try {
    if (via === 'bluetooth') await printer!.kirim(bytes);
    else if (via === 'usb') await printViaWebUsb(bytes);
    else if (via === 'rawbt') {
      if (!/Android/i.test(navigator.userAgent)) return pesan('RawBT hanya ada di Android.', true);
      openRawBtAndroid(bytes);
    } else if (via === 'png') {
      const l = document.createElement('a');
      l.href = c.toDataURL('image/png'); l.download = `struk-${(a.trx.nomor || 'kosong').replace(/[^\w-]+/g, '-')}${salinan ? '-salinan' : ''}.png`; l.click();
    } else {
      const mm = a.setelan.kertas;
      const isi = mm === 80 ? 76 : 54;
      const img = $<HTMLImageElement>('cetak-img');
      img.src = c.toDataURL(); await img.decode();
      img.style.width = `${isi}mm`;
      let s = document.getElementById('halaman');
      if (!s) { s = document.createElement('style'); s.id = 'halaman'; document.head.append(s); }
      s.textContent = `@page{margin:0;size:${mm}mm ${Math.ceil((isi * c.height) / c.width) + 4}mm}`;
      window.print();
    }
  } catch (e) { return pesan(galat(e), true); }
  if (blangko(a.trx)) return pesan(via === 'png' ? 'Struk kosong disimpan.' : 'Struk kosong dikirim ke printer.');
  if (!salinan) catat(a);
  segarkan();
  pesan(`Nota ${a.trx.nomor || 'tanpa nomor'} ${via === 'png' ? 'disimpan' : 'dikirim ke printer'}. Cetakan berikutnya bertanda SALINAN.`);
}

/** Mengisi kolom identitas dan setelan dari data yang sedang dipakai. */
function susunIdentitas(): void {
  for (const k of ['nama', 'alamat', 'telepon'] as const) $(`u-${k}`).value = usaha[k];
  $('s-kertas').value = String(setelan.kertas);
  $('s-potong').checked = setelan.potong;
  document.querySelectorAll<HTMLInputElement>('[name=format]').forEach((i) => { i.checked = i.value === String(setelan.format); });
}
for (const k of ['nama', 'alamat', 'telepon'] as const) {
  $(`u-${k}`).addEventListener('input', () => { usaha[k] = $(`u-${k}`).value; simpan('usaha', usaha); segarkan(); });
}

/** Susunan yang disimpan pengguna; nomor nota, waktu, dan jumlah penjualan tidak ikut. */
interface Templat { nama: string; usaha: Usaha; setelan: Setelan; tetap: Partial<Transaksi> }
const tetapDari = (t: Transaksi): Partial<Transaksi> => Object.fromEntries(TETAP.map((k) => [k, t[k]]));
const bacaTemplat = () => baca<Templat[]>('templat', []);
function pesanTemplat(teks: string, salah = false): void {
  $('pesan-templat').textContent = teks;
  $('pesan-templat').classList.toggle('salah', salah);
}
function susunTemplat(): void {
  $('templat').replaceChildren(...bacaTemplat().map((m) => {
    const d = document.createElement('div'); d.className = 'riw';
    const s = document.createElement('span'); s.textContent = `${m.nama} (Format ${m.setelan.format}, ${m.setelan.kertas} mm)`;
    const tombol = (teks: string) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = teks;
      return b;
    };
    const pakai = tombol('Pakai'); pakai.setAttribute('aria-label', `Pakai template ${m.nama}`);
    pakai.addEventListener('click', () => void pakaiTemplat(m));
    const hapus = tombol('Hapus'); hapus.setAttribute('aria-label', `Hapus template ${m.nama}`);
    hapus.addEventListener('click', () => {
      if (hapus.textContent === 'Hapus') {
        hapus.textContent = 'Yakin hapus?'; hapus.setAttribute('aria-label', `Yakin hapus template ${m.nama}?`);
        return;
      }
      if (!simpan('templat', bacaTemplat().filter((x) => x.nama !== m.nama))) return;
      susunTemplat(); pesanTemplat(`Template "${m.nama}" dihapus.`);
    });
    hapus.addEventListener('blur', () => { hapus.textContent = 'Hapus'; hapus.setAttribute('aria-label', `Hapus template ${m.nama}`); });
    d.append(s, pakai, hapus); return d;
  }));
}
function simpanTemplat(): void {
  const nama = $('n-templat').value.trim();
  if (!nama) { $('n-templat').focus(); return pesanTemplat('Isi nama template dulu.', true); }
  const daftar = bacaTemplat();
  const i = daftar.findIndex((m) => m.nama.toLowerCase() === nama.toLowerCase());
  const baru: Templat = { nama, usaha, setelan, tetap: tetapDari(trx) };
  if (i >= 0) daftar[i] = baru; else daftar.push(baru);
  if (!simpan('templat', daftar)) return pesanTemplat('Template tidak tersimpan karena penyimpanan browser penuh. Hapus template lama, lalu coba lagi.', true);
  susunTemplat();
  $('n-templat').value = '';
  pesanTemplat(i >= 0 ? `Template "${nama}" diperbarui.` : `Template "${nama}" disimpan.`);
}
async function pakaiTemplat(m: Templat): Promise<void> {
  const isi = structuredClone(m);
  for (const k of Object.keys(usaha)) delete (usaha as unknown as Record<string, unknown>)[k];
  Object.assign(usaha, isi.usaha); Object.assign(setelan, isi.setelan);
  simpan('usaha', usaha); simpan('setelan', setelan); simpan('tetap', isi.tetap);
  // Struk yang sudah dicetak tidak boleh terbuka lagi sebagai struk asli, jadi mulai dari struk baru.
  if (terkunci) { terkunci = null; trx = transaksiBaru(); } else Object.assign(trx, isi.tetap);
  if (trx.harga && trx.total) trx.liter = trx.total / trx.harga;
  susunIdentitas(); susunForm();
  await gantiLogo(usaha.logo);
  pesan(''); pesanTemplat(`Template "${m.nama}" dipakai.`);
}
$('simpan-templat').addEventListener('click', simpanTemplat);
$('n-templat').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); simpanTemplat(); } });

$('u-penutup').addEventListener('input', () => { usaha.penutup = $('u-penutup').value; simpan('usaha', usaha); segarkan(); });
$('penutup-bawaan').addEventListener('click', () => { delete usaha.penutup; simpan('usaha', usaha); susunForm(); segarkan(); });
async function gantiLogo(src: string): Promise<void> {
  usaha.logo = src; simpan('usaha', usaha);
  if (!terkunci) await muatLogo(src);
  segarkan();
}
$('u-logo').addEventListener('change', async () => {
  const f = $('u-logo').files?.[0];
  if (!f) return;
  const url = URL.createObjectURL(f);
  try {
    const img = await muatGambar(url);
    const skala = Math.min(1, 576 / img.naturalWidth);
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * skala); c.height = Math.round(img.naturalHeight * skala);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    await gantiLogo(c.toDataURL('image/png'));
  } catch { pesan('Berkas itu bukan gambar yang bisa dibaca.', true); }
  finally { URL.revokeObjectURL(url); $('u-logo').value = ''; }
});
$('hapus-logo').addEventListener('click', () => void gantiLogo(''));
/** Tata letak logo juga berlaku untuk struk yang sedang terbuka, termasuk cetakan salinannya. */
function aturLogo(ubah: Pick<Usaha, 'logoUkuran' | 'logoPosisi'>): void {
  Object.assign(usaha, ubah);
  if (terkunci) terkunci = { ...terkunci, usaha: { ...terkunci.usaha, ...ubah } };
  segarkan();
}
$('l-ukuran').addEventListener('input', () => aturLogo({ logoUkuran: Number($('l-ukuran').value) }));
$('l-posisi').addEventListener('input', () => aturLogo({ logoPosisi: Number($('l-posisi').value) }));
for (const id of ['l-ukuran', 'l-posisi']) $(id).addEventListener('change', () => simpan('usaha', usaha));
$('logo-bawaan').addEventListener('click', () => { aturLogo({ logoUkuran: undefined, logoPosisi: undefined }); simpan('usaha', usaha); });

function susunFormat(): void {
  const contoh: Omit<Arsip, 'setelan'> = {
    usaha: { nama: 'POM MINI', alamat: 'JL. CONTOH NO. 1', telepon: '0800', logo: '' },
    trx: {
      nomor: '11', waktu: Date.now(), dicetak: Date.now(), shift: '3', pompa: '2', selang: '1', operator: 'SITI', jenis: 'BENSIN',
      harga: 10000, liter: 1.5, total: 15000, bayar: 20000, plat: 'DN 1234 XX', odometer: '12345',
    },
  };
  $('formats').replaceChildren(...FORMAT_IDS.map((id) => {
    const l = document.createElement('label');
    const i = document.createElement('input');
    i.type = 'radio'; i.name = 'format'; i.value = String(id); i.checked = id === setelan.format;
    i.addEventListener('change', () => { setelan.format = id; simpan('setelan', setelan); susunForm(); segarkan(); });
    const g = document.createElement('img');
    g.alt = ''; g.src = gambar({ ...contoh, setelan: { kertas: 58, format: id, potong: false } }, false).toDataURL();
    l.append(i, g, `Format ${id}`); return l;
  }));
}
susunFormat(); susunIdentitas(); susunTemplat();
$('s-kertas').addEventListener('change', () => { setelan.kertas = $('s-kertas').value === '80' ? 80 : 58; simpan('setelan', setelan); void gantiLogo(usaha.logo); });
$('s-potong').addEventListener('change', () => { setelan.potong = $('s-potong').checked; simpan('setelan', setelan); });
$('t-waktu').addEventListener('input', () => {
  trx.waktu = $('t-waktu').value ? new Date($('t-waktu').value).getTime() : 0;
  trx.dicetak = Date.now();
  segarkan();
});
$('sekarang').addEventListener('click', () => {
  trx.waktu = trx.dicetak = Math.floor(Date.now() / 1000) * 1000;
  $('t-waktu').value = isiWaktu(trx.waktu);
  segarkan();
});
for (const k of [...TEKS, ...ANGKA]) {
  $(`t-${k}`).addEventListener('input', () => {
    const v = $(`t-${k}`).value;
    if (k === 'harga' || k === 'total' || k === 'liter' || k === 'bayar') trx[k] = bacaAngka(v); else trx[k] = v;
    if (k === 'total') { trx.liter = trx.harga ? trx.total / trx.harga : 0; $('t-liter').value = angka(trx.liter); }
    if (k === 'liter') { trx.total = Math.round(trx.liter * trx.harga); $('t-total').value = angka(trx.total); }
    if (k === 'harga' && trx.harga) {
      // Nominal yang sudah diisi dipertahankan, liternya yang menyesuaikan.
      if (trx.total) { trx.liter = trx.total / trx.harga; $('t-liter').value = angka(trx.liter); }
      else { trx.total = Math.round(trx.liter * trx.harga); $('t-total').value = angka(trx.total); }
    }
    simpan('tetap', tetapDari(trx));
    segarkan();
  });
}
const tombolCetak = document.querySelectorAll<HTMLButtonElement>('#cetak button');
tombolCetak.forEach((b) => b.addEventListener('click', async () => {
  tombolCetak.forEach((x) => { x.disabled = true; });
  try { await cetak(b.dataset.via!); } finally {
    // Jeda singkat supaya klik ganda tidak mencetak dua lembar.
    setTimeout(() => tombolCetak.forEach((x) => { x.disabled = false; }), 800);
  }
}));
// Mulai menyambung saat transaksi diisi, supaya printer sudah siap ketika tombol cetak ditekan.
$('f-trx').addEventListener('focusin', () => printer?.siapkan());
window.addEventListener('pagehide', () => void printer?.putus());
$('form').addEventListener('input', () => { if (!terkunci) pesan(''); });
for (const jenis of ['pasangan', 'ble'] as const) {
  const b = $<HTMLButtonElement>(`p-${jenis}`);
  b.disabled = !didukung[jenis];
  b.addEventListener('click', () => void pilih(jenis));
}
if (!didukung.pasangan && !didukung.ble) pesanPrinter('Browser ini tidak bisa memilih printer Bluetooth. Buka halaman ini di Chrome.', true);
$('p-tes').addEventListener('click', async () => {
  if (!printer) return;
  const tombol = $<HTMLButtonElement>('p-tes');
  tombol.disabled = true;
  pesanPrinter('Mengirim tes cetak...');
  try { await printer.kirim(strukTes(setelan.kertas)); pesanPrinter('Tes cetak terkirim.'); }
  catch (e) { pesanPrinter(galat(e), true); }
  tombol.disabled = false;
});
$('p-windows').hidden = !WINDOWS;
tampilPrinter();
void pulihkanPrinter(baca('printer', null)).then((p) => { if (p && !printer) { printer = p; tampilPrinter(); } });
$('form').addEventListener('submit', (e) => e.preventDefault());
$('baru').addEventListener('click', () => { terkunci = null; trx = transaksiBaru(); susunForm(); void gantiLogo(usaha.logo); pesan(''); });

$<HTMLDetailsElement>('d-usaha').open = !usaha.nama;
susunForm(); susunRiwayat(); void gantiLogo(usaha.logo);

$('versi').textContent = __VERSI__;
// GitHub Pages menyuruh browser menyimpan halaman 10 menit, jadi versi lama bisa tetap terbuka.
if (location.protocol.startsWith('http')) {
  fetch(location.pathname, { cache: 'no-store' })
    .then((r) => (r.ok ? r.text() : __VERSI__))
    .then((html) => { $('p-baru').hidden = html.includes(__VERSI__); })
    .catch(() => undefined);
}
$('muat-baru').addEventListener('click', () => {
  void fetch(location.href, { cache: 'reload' }).finally(() => location.reload());
});
