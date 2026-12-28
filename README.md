# Struk Thermal

Aplikasi cetak struk untuk printer thermal 58 mm dan 80 mm. Template: Toko, BBM, Kafe, Jasa, dan Ringkas.

Buka: https://meowtret.github.io/strukpom/

- Nama usaha, alamat, dan logo diisi sendiri. Semua data tersimpan di browser pemakai, tidak dikirim ke server.
- Nomor struk dan waktu terisi otomatis. Cetak ulang bertanda SALINAN.
- Cetak lewat Bluetooth (BLE), USB, RawBT (Android), printer sistem, atau simpan sebagai gambar. Pakai Chrome atau Edge.

## Mengubah aplikasi

Kode ada di `apps/struk`. `index.html` di folder utama adalah hasil build, jadi jangan diubah langsung.

```bash
pnpm install
pnpm test
pnpm build
```

Mesin struk di `packages/core` berasal dari [Thermal Studio](https://github.com/Faizpi/thermalstudio) (lisensi MIT, lihat `LICENSE`).
