import './style.css';
import { ditherRgbaToMonoBitmap, encodeEscPos, monoBitmapToRgba, type LineItem, type MonoBitmap } from '@thermal-studio/core';
import { openRawBtAndroid, printViaWebBluetooth, printViaWebUsb } from './hardwarePrint';
import { bacaAngka, buatDokumen, hitung, rupiah, susunBaris, TEMPLATES, type Setelan, type TemplateId, type Transaksi, type Usaha } from './template';

const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;
interface Arsip { usaha: Usaha; setelan: Setelan; trx: Transaksi }

const dua = (n: number) => String(n).padStart(2, '0');
function baca<T>(kunci: string, awal: T): T {
  try { return JSON.parse(localStorage.getItem(`struk:${kunci}`) ?? 'null') ?? awal; } catch { return awal; }
}
function simpan(kunci: string, isi: unknown): void {
  try { localStorage.setItem(`struk:${kunci}`, JSON.stringify(isi)); }
  catch { pesan('Data tidak bisa disimpan di browser ini.', true); }
}

const usaha: Usaha = baca('usaha', { nama: '', alamat: '', telepon: '', footer: 'Terima kasih', logo: '' });
const setelan: Setelan = baca('setelan', { kertas: 58, template: 'toko', potong: false });
let riwayat: Arsip[] = baca('riwayat', []);
let trx = transaksiBaru();
let terkunci: Arsip | null = null; // struk yang sudah dicetak; cetak berikutnya adalah salinan
let logo: MonoBitmap | undefined;

function sekarang(): { tgl: string; waktu: string } {
  const d = new Date();
  return {
    tgl: `${d.getFullYear()}${dua(d.getMonth() + 1)}${dua(d.getDate())}`,
    waktu: `${dua(d.getDate())}/${dua(d.getMonth() + 1)}/${d.getFullYear()} ${dua(d.getHours())}:${dua(d.getMinutes())}`,
  };
}
function transaksiBaru(): Transaksi {
  const { tgl, waktu } = sekarang();
  const urut = baca('urut', { tgl: '', n: 0 });
  return {
    nomor: `${tgl}-${String((urut.tgl === tgl ? urut.n : 0) + 1).padStart(3, '0')}`, waktu,
    kolom: { kasir: baca('kasir', '') }, items: [barang()], diskon: 0, servis: 0, pajak: 0, metode: 'Tunai', bayar: 0,
  };
}
function barang(): LineItem {
  const bbm = setelan.template === 'bbm';
  return { id: `b${Date.now()}${Math.random()}`, name: '', qty: bbm ? 0 : 1, unit: bbm ? 'liter' : '', price: 0 };
}

function pesan(teks: string, salah = false): void {
  $('pesan').textContent = teks;
  $('pesan').classList.toggle('salah', salah);
}

function muatGambar(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, gagal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = gagal; i.src = src; });
}
async function siapkanLogo(src: string, kertas: 58 | 80): Promise<MonoBitmap | undefined> {
  if (!src) return undefined;
  const img = await muatGambar(src);
  const w = kertas === 80 ? 240 : 160;
  const h = Math.min(w * 1.5, Math.max(8, Math.round((w * img.naturalHeight) / img.naturalWidth)));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h);
  return ditherRgbaToMonoBitmap(x.getImageData(0, 0, w, h).data, w, h, { method: 'floyd-steinberg', threshold: 128, invert: false });
}

/** Menggambar struk pada resolusi kepala cetak (384 atau 576 titik), sel huruf 12x24. */
function gambar(a: Arsip, salinan: boolean, bmp?: MonoBitmap): HTMLCanvasElement {
  const baris = susunBaris(buatDokumen(a.usaha, a.setelan, a.trx, salinan));
  const lebar = a.setelan.kertas === 80 ? 576 : 384;
  const tepi = 24;
  const tinggi = (b: (typeof baris)[number]) =>
    b.jenis === 'logo' ? (bmp ? bmp.heightPx + 12 : 0) : b.jenis === 'spasi' ? b.jumlah * 24 : b.size === '2x2' ? 56 : 28;
  const c = document.createElement('canvas');
  c.width = lebar + tepi * 2;
  c.height = tepi + baris.reduce((s, b) => s + tinggi(b), 0);
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = '#000'; x.textAlign = 'center'; x.textBaseline = 'middle';
  let y = tepi;
  for (const b of baris) {
    if (b.jenis === 'logo' && bmp) {
      const data = new ImageData(new Uint8ClampedArray(monoBitmapToRgba(bmp)), bmp.widthPx, bmp.heightPx);
      x.putImageData(data, Math.round((c.width - bmp.widthPx) / 2), y);
    } else if (b.jenis === 'teks') {
      const sel = b.size === '2x2' ? 24 : 12;
      const total = b.teks.length * sel;
      const x0 = tepi + (b.align === 'center' ? (lebar - total) / 2 : b.align === 'right' ? lebar - total : 0);
      x.font = `${b.bold ? 700 : 400} ${sel === 24 ? 40 : 20}px "Courier New", "Liberation Mono", monospace`;
      [...b.teks].forEach((ch, i) => x.fillText(ch, x0 + (i + 0.5) * sel, y + tinggi(b) / 2));
    }
    y += tinggi(b);
  }
  return c;
}

const aktif = (): Arsip => terkunci ?? { usaha, setelan, trx };
function terisi(a: Arsip): Arsip { return { ...a, trx: { ...a.trx, items: a.trx.items.filter((i) => i.name.trim()) } }; }

function segarkan(): void {
  const a = terisi(aktif());
  const c = gambar(a, terkunci !== null, logo);
  const img = $<HTMLImageElement>('pratinjau');
  img.src = c.toDataURL();
  img.className = `k${a.setelan.kertas}`;
  img.alt = susunBaris(buatDokumen(a.usaha, a.setelan, a.trx, terkunci !== null)).map((b) => (b.jenis === 'teks' ? b.teks : '')).join('\n');
  const h = hitung(a.trx);
  $('total').textContent = `Total ${rupiah(h.grandTotal)}${a.trx.bayar > h.grandTotal ? `, kembali ${rupiah(h.change)}` : ''}`;
  $('nomor').textContent = `No. ${a.trx.nomor}`;
  $<HTMLFieldSetElement>('f-trx').disabled = terkunci !== null;
  $<HTMLFieldSetElement>('f-template').disabled = terkunci !== null;
}

function masukan(label: string, nilai: string, saat: (v: string) => void, mode = 'text'): HTMLLabelElement {
  const l = document.createElement('label');
  const i = document.createElement('input');
  l.append(label, i);
  i.value = nilai; i.inputMode = mode;
  i.addEventListener('input', () => { saat(i.value); segarkan(); });
  return l;
}
const angka = (n: number) => (n ? new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 }).format(n) : '');

function susunForm(): void {
  $('kolom').replaceChildren(...TEMPLATES[setelan.template].kolom.map(([k, label]) =>
    masukan(label, trx.kolom[k] ?? '', (v) => { trx.kolom[k] = v; if (k === 'kasir') simpan('kasir', v); })));
  $('items').replaceChildren(...trx.items.map((it) => {
    const d = document.createElement('div');
    d.className = setelan.template === 'bbm' ? 'item bbm' : 'item';
    const hapus = document.createElement('button');
    hapus.type = 'button'; hapus.className = 'btn'; hapus.textContent = '×';
    hapus.setAttribute('aria-label', 'Hapus barang');
    hapus.addEventListener('click', () => {
      trx.items = trx.items.filter((x) => x !== it);
      if (!trx.items.length) trx.items.push(barang());
      susunForm(); segarkan();
    });
    const bbm = setelan.template === 'bbm';
    const jumlah = masukan(bbm ? 'Liter' : 'Jumlah', angka(it.qty), (v) => { it.qty = bacaAngka(v); isiNominal(); }, 'decimal');
    const harga = masukan(bbm ? 'Harga per liter (Rp)' : 'Harga (Rp)', angka(it.price), (v) => { it.price = bacaAngka(v); isiNominal(); }, 'numeric');
    const nominal = masukan('Nominal (Rp)', angka(Math.round(it.qty * it.price)), (v) => {
      if (!it.price) return;
      it.qty = bacaAngka(v) / it.price;
      jumlah.querySelector('input')!.value = angka(it.qty);
    }, 'numeric');
    const isiNominal = () => { nominal.querySelector('input')!.value = angka(Math.round(it.qty * it.price)); };
    d.append(
      masukan(bbm ? 'Jenis BBM' : 'Nama barang', it.name, (v) => { it.name = v; }),
      ...(bbm ? [harga, jumlah, nominal] : [jumlah, masukan('Satuan', it.unit ?? '', (v) => { it.unit = v; }), harga]),
      hapus,
    );
    return d;
  }));
  for (const k of ['diskon', 'servis', 'pajak', 'bayar'] as const) $(`t-${k}`).value = angka(trx[k]);
  $<HTMLSelectElement>('t-metode').value = trx.metode;
}

function susunRiwayat(): void {
  const wadah = $('riwayat');
  if (!riwayat.length) { wadah.textContent = 'Belum ada struk yang dicetak.'; return; }
  wadah.replaceChildren(...riwayat.map((a) => {
    const d = document.createElement('div'); d.className = 'riw';
    const s = document.createElement('span'); s.textContent = `${a.trx.nomor}, ${rupiah(hitung(a.trx).grandTotal)}`;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = 'Buka';
    b.addEventListener('click', () => void buka(a));
    d.append(s, b); return d;
  }));
}
async function buka(a: Arsip): Promise<void> {
  terkunci = a;
  logo = await siapkanLogo(a.usaha.logo, a.setelan.kertas).catch(() => undefined);
  segarkan();
  pesan(`Struk ${a.trx.nomor} dibuka. Cetakannya bertanda SALINAN.`);
}

function catat(a: Arsip): void {
  const [tgl, n] = a.trx.nomor.split('-');
  simpan('urut', { tgl, n: Number(n) });
  // Logo tidak ikut disalin ke setiap riwayat supaya penyimpanan browser tidak penuh.
  riwayat = [structuredClone({ ...a, usaha: { ...a.usaha, logo: '' } }), ...riwayat].slice(0, 200);
  simpan('riwayat', riwayat);
  terkunci = structuredClone(a);
  susunRiwayat();
}

function galat(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (e instanceof DOMException && e.name === 'NotFoundError') return 'Tidak ada printer yang dipilih.';
  if (/not supported/i.test(m)) return 'Browser ini tidak mendukung cara cetak itu. Pakai Chrome atau Edge, atau pilih cara lain.';
  return `Struk gagal dikirim ke printer. Periksa apakah printer menyala, lalu coba lagi. (${m})`;
}

async function cetak(via: string): Promise<void> {
  if (!terkunci) trx.waktu = sekarang().waktu;
  const a = terisi(aktif());
  const salinan = terkunci !== null;
  if (!a.usaha.nama.trim()) { $<HTMLDetailsElement>('d-usaha').open = true; $('u-nama').focus(); return pesan('Isi nama usaha dulu.', true); }
  if (!a.trx.items.length) return pesan('Isi minimal satu nama barang.', true);
  const c = gambar(a, salinan, logo);
  const { bytes } = encodeEscPos(buatDokumen(a.usaha, a.setelan, a.trx, salinan), { bitmaps: logo ? { logo } : {} });
  pesan('Mengirim ke printer...');
  try {
    if (via === 'bluetooth') await printViaWebBluetooth(bytes);
    else if (via === 'usb') await printViaWebUsb(bytes);
    else if (via === 'rawbt') {
      if (!/Android/i.test(navigator.userAgent)) return pesan('RawBT hanya ada di Android.', true);
      openRawBtAndroid(bytes);
    } else if (via === 'png') {
      const l = document.createElement('a');
      l.href = c.toDataURL('image/png'); l.download = `struk-${a.trx.nomor}${salinan ? '-salinan' : ''}.png`; l.click();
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
  if (!salinan) catat(a);
  segarkan();
  pesan(`Struk ${a.trx.nomor} ${via === 'png' ? 'disimpan' : 'dikirim ke printer'}. Cetakan berikutnya bertanda SALINAN.`);
}

for (const k of ['nama', 'alamat', 'telepon', 'footer'] as const) {
  $(`u-${k}`).value = usaha[k];
  $(`u-${k}`).addEventListener('input', () => { usaha[k] = $(`u-${k}`).value; simpan('usaha', usaha); segarkan(); });
}
async function gantiLogo(src: string): Promise<void> {
  usaha.logo = src; simpan('usaha', usaha);
  if (!terkunci) logo = await siapkanLogo(src, setelan.kertas).catch(() => undefined);
  segarkan();
}
$('u-logo').addEventListener('change', async () => {
  const f = $('u-logo').files?.[0];
  if (!f) return;
  const url = URL.createObjectURL(f);
  try {
    const img = await muatGambar(url);
    const skala = Math.min(1, 480 / img.naturalWidth);
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * skala); c.height = Math.round(img.naturalHeight * skala);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    await gantiLogo(c.toDataURL('image/png'));
  } catch { pesan('Berkas itu bukan gambar yang bisa dibaca.', true); }
  finally { URL.revokeObjectURL(url); $('u-logo').value = ''; }
});
$('hapus-logo').addEventListener('click', () => void gantiLogo(''));

$('templates').replaceChildren(...(Object.keys(TEMPLATES) as TemplateId[]).map((id) => {
  const l = document.createElement('label');
  const i = document.createElement('input');
  i.type = 'radio'; i.name = 'template'; i.value = id; i.checked = id === setelan.template;
  i.addEventListener('change', () => { setelan.template = id; simpan('setelan', setelan);
    trx.items = trx.items.map((x) => (x.name.trim() ? x : barang())); susunForm(); segarkan(); });
  const b = document.createElement('b'); b.textContent = TEMPLATES[id].nama;
  l.append(i, b, TEMPLATES[id].ket); return l;
}));
$('s-kertas').value = String(setelan.kertas);
$('s-kertas').addEventListener('change', () => { setelan.kertas = $('s-kertas').value === '80' ? 80 : 58; simpan('setelan', setelan); void gantiLogo(usaha.logo); });
$('s-potong').checked = setelan.potong;
$('s-potong').addEventListener('change', () => { setelan.potong = $('s-potong').checked; simpan('setelan', setelan); });
$('tambah').addEventListener('click', () => {
  trx.items.push(barang()); susunForm();
  $('items').lastElementChild?.querySelector('input')?.focus();
});
for (const k of ['diskon', 'servis', 'pajak', 'bayar'] as const) $(`t-${k}`).addEventListener('input', () => { trx[k] = bacaAngka($(`t-${k}`).value); segarkan(); });
$('t-metode').addEventListener('change', () => { trx.metode = $('t-metode').value; segarkan(); });
document.querySelectorAll<HTMLButtonElement>('#cetak button').forEach((b) => b.addEventListener('click', () => void cetak(b.dataset.via!)));
$('form').addEventListener('input', () => { if (!terkunci) pesan(''); });
$('form').addEventListener('submit', (e) => e.preventDefault());
$('baru').addEventListener('click', () => { terkunci = null; trx = transaksiBaru(); susunForm(); void gantiLogo(usaha.logo); pesan(''); });

$<HTMLDetailsElement>('d-usaha').open = !usaha.nama;
susunForm(); susunRiwayat(); void gantiLogo(usaha.logo);
