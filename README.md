# Struk Thermal

Aplikasi cetak struk untuk printer thermal 58 mm dan 80 mm. Ada sembilan format struk penjualan BBM untuk pom mini.

Buka: https://meowtret.github.io/strukpom/

- Nama usaha, alamat, dan logo diisi sendiri. Semua data tersimpan di browser pemakai, tidak dikirim ke server.
- Nomor nota dan waktu penjualan diisi sendiri. Struk yang dibuat lebih dari 15 menit setelah penjualan juga memuat waktu cetak. Cetak ulang bertanda SALINAN.
- Printer Bluetooth dipilih sekali, lalu dipakai lagi. Printer Bluetooth klasik perlu dipasangkan dulu di pengaturan Bluetooth HP.
- Cetak lewat Bluetooth, USB, RawBT (Android), printer sistem, atau simpan sebagai gambar. Pakai Chrome atau Edge.

## Mengubah aplikasi

Kode ada di `apps/struk`. `index.html` di folder utama adalah hasil build, jadi jangan diubah langsung.

```bash
pnpm install
pnpm test
pnpm build
```

Mesin struk di `packages/core` berasal dari [Thermal Studio](https://github.com/Faizpi/thermalstudio) (lisensi MIT, lihat `LICENSE`).
