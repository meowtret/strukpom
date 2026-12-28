/** Memilih printer Bluetooth sekali, lalu memakainya lagi untuk cetakan berikutnya. */
export type JenisPrinter = 'pasangan' | 'ble';
export interface Printer { jenis: JenisPrinter; id: string; nama: string;
  /** Menyambungkan lebih awal supaya cetakan pertama tidak menunggu. Kegagalan diabaikan. */
  siapkan(): void;
  kirim(bytes: Uint8Array): Promise<void>;
  putus(): Promise<void>;
}

const LAYANAN_BLE = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  0xff00, 0xffe0, 0xfff0,
];

interface Port {
  open(o: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  writable: WritableStream<Uint8Array> | null;
  getInfo(): { bluetoothServiceClassId?: number | string };
}
interface Karakteristik {
  properties: { write?: boolean; writeWithoutResponse?: boolean };
  writeValueWithoutResponse(d: BufferSource): Promise<void>;
  writeValueWithResponse(d: BufferSource): Promise<void>;
}
interface Perangkat {
  id: string;
  name?: string;
  gatt?: {
    connected: boolean;
    connect(): Promise<{ getPrimaryServices(): Promise<Array<{ getCharacteristics(): Promise<Karakteristik[]> }>> }>;
    disconnect(): void;
  };
}
const nav = navigator as unknown as {
  serial?: { requestPort(o: object): Promise<Port>; getPorts(): Promise<Port[]> };
  bluetooth?: { requestDevice(o: object): Promise<Perangkat>; getDevices?(): Promise<Perangkat[]> };
};
export const didukung: Record<JenisPrinter, boolean> = { pasangan: !!nav.serial, ble: !!nav.bluetooth };

const jeda = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Port COM yang salah (arah masuk) bisa diam selamanya, jadi tiap langkah dibatasi waktunya. */
export class TidakMenjawab extends Error {}
function batasi<T>(p: Promise<T>): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  const habis = new Promise<never>((_, gagal) => { t = setTimeout(() => gagal(new TidakMenjawab()), 15_000); });
  return Promise.race([p, habis]).finally(() => clearTimeout(t));
}

/** Satu sambungan yang sedang terbuka. */
interface Saluran {
  hidup(): boolean;
  tulis(bytes: Uint8Array, potonganTerkirim: () => void): Promise<void>;
  tutup(): Promise<void>;
}
const DIAM_MAKS = 3 * 60_000;

/**
 * Membuka sambungan Bluetooth makan waktu beberapa detik, jadi sambungan dipakai lagi untuk cetakan
 * berikutnya dan baru dilepas setelah tiga menit diam, supaya printer bisa dipakai perangkat lain.
 */
function pertahankan(buka: () => Promise<Saluran>): Pick<Printer, 'siapkan' | 'kirim' | 'putus'> {
  let saluran: Promise<Saluran> | null = null;
  let antre: Promise<unknown> = Promise.resolve();
  let diam: ReturnType<typeof setTimeout> | undefined;
  const lepas = async () => {
    clearTimeout(diam);
    const lama = saluran;
    saluran = null;
    await lama?.then((s) => s.tutup()).catch(() => undefined);
  };
  const tunda = () => { clearTimeout(diam); diam = setTimeout(() => void giliran(lepas), DIAM_MAKS); };
  const sambung = async (): Promise<{ s: Saluran; baru: boolean }> => {
    if (saluran) {
      const s = await saluran.catch(() => null);
      if (s?.hidup()) return { s, baru: false };
      await lepas();
    }
    saluran = buka();
    try { return { s: await saluran, baru: true }; } catch (e) { saluran = null; throw e; }
  };
  const giliran = <T>(kerja: () => Promise<T>): Promise<T> => {
    const hasil = antre.then(kerja);
    antre = hasil.catch(() => undefined);
    return hasil;
  };
  return {
    siapkan: () => { void giliran(async () => { await sambung(); tunda(); }).catch(() => undefined); },
    putus: () => giliran(lepas),
    kirim: (bytes) => giliran(async () => {
      for (;;) {
        const { s, baru } = await sambung();
        let terkirim = false;
        try {
          await s.tulis(bytes, () => { terkirim = true; });
          return tunda();
        } catch (e) {
          await lepas();
          // Sambungan lama ternyata putus dan belum ada yang terkirim: sambungkan ulang sekali.
          if (baru || terkirim) throw e;
        }
      }
    }),
  };
}

function dariPort(port: Port): Printer {
  const tutup = () => Promise.race([port.close().catch(() => undefined), jeda(2000)]) as Promise<void>;
  return {
    jenis: 'pasangan', id: '', nama: 'Printer yang sudah dipasangkan',
    ...pertahankan(async () => {
      try { await batasi(port.open({ baudRate: 9600 })); }
      catch (e) { if (e instanceof TidakMenjawab) void tutup(); throw e; }
      return {
        hidup: () => port.writable !== null,
        tutup,
        async tulis(bytes, potonganTerkirim) {
          if (!port.writable) throw new Error('Port printer tidak bisa ditulisi');
          const w = port.writable.getWriter();
          try {
            for (let i = 0; i < bytes.length; i += 512) {
              await batasi(w.write(bytes.slice(i, i + 512)));
              potonganTerkirim();
            }
            await batasi(w.close()); // menunggu semua data terkirim; port tetap terbuka
          } catch (e) {
            void w.abort().catch(() => undefined);
            throw e;
          } finally { w.releaseLock(); }
        },
      };
    }),
  };
}

function dariPerangkat(p: Perangkat): Printer {
  return {
    jenis: 'ble', id: p.id, nama: p.name || 'Printer tanpa nama',
    ...pertahankan(async () => {
      const gatt = p.gatt;
      if (!gatt) throw new Error('Perangkat ini tidak menerima sambungan');
      const server = await batasi(gatt.connect());
      let tujuan: Karakteristik | undefined;
      try {
        for (const s of await server.getPrimaryServices()) {
          tujuan = (await s.getCharacteristics()).find((k) => k.properties.writeWithoutResponse || k.properties.write);
          if (tujuan) break;
        }
        if (!tujuan) throw new Error('Perangkat ini bukan printer yang dikenali');
      } catch (e) { gatt.disconnect(); throw e; }
      const k = tujuan;
      return {
        hidup: () => gatt.connected,
        async tutup() { await jeda(300); gatt.disconnect(); }, // beri waktu potongan terakhir sampai
        async tulis(bytes, potonganTerkirim) {
          for (let i = 0; i < bytes.length; i += 100) {
            const d = bytes.slice(i, i + 100);
            if (k.properties.write) await batasi(k.writeValueWithResponse(d));
            else { await batasi(k.writeValueWithoutResponse(d)); await jeda(15); }
            potonganTerkirim();
          }
        },
      };
    }),
  };
}

/**
 * Membuka daftar printer milik browser. Port serial tidak disaring, karena di Windows printer
 * Bluetooth klasik bisa muncul sebagai port COM biasa.
 * Harus dipanggil langsung dari ketukan pengguna.
 */
export async function pilihPrinter(jenis: JenisPrinter): Promise<Printer> {
  if (jenis === 'pasangan') return dariPort(await nav.serial!.requestPort({}));
  return dariPerangkat(await nav.bluetooth!.requestDevice({ acceptAllDevices: true, optionalServices: LAYANAN_BLE }));
}

/** Memakai lagi printer terakhir tanpa memilih ulang, kalau browser mengizinkan. */
export async function pulihkanPrinter(simpanan: { jenis: JenisPrinter; id: string } | null): Promise<Printer | null> {
  try {
    if (simpanan?.jenis === 'pasangan') {
      const semua = (await nav.serial?.getPorts()) ?? [];
      return semua.length === 1 ? dariPort(semua[0]) : null; // lebih dari satu: jangan menebak
    }
    if (simpanan?.jenis === 'ble') {
      const p = (await nav.bluetooth?.getDevices?.())?.find((x) => x.id === simpanan.id);
      return p ? dariPerangkat(p) : null;
    }
  } catch { /* pengguna tinggal memilih ulang */ }
  return null;
}

export function strukTes(kertas: 58 | 80): Uint8Array {
  const kolom = kertas === 80 ? 48 : 32;
  const teks = `TES CETAK\nPrinter tersambung.\n${'-'.repeat(kolom)}\nGaris di atas harus satu baris\npenuh.\n\n\n\n`;
  return Uint8Array.from([0x1b, 0x40, ...[...teks].map((c) => c.charCodeAt(0))]);
}
