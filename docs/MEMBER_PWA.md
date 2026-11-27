# Portal Anggota PWA

## Ringkasan

Portal mobile untuk anggota koperasi, berjalan di aplikasi Next.js yang sama dengan backoffice. Desain mengacu pada Figma `SIKO`, halaman `Mobile App`.

## Routing dan Akses

| Rute                       | Isi                                             |
| -------------------------- | ----------------------------------------------- |
| `/login`                   | Login NIP/email, aktivasi undangan, Google SSO  |
| `/anggota`                 | Beranda: saldo, cicilan bulan ini               |
| `/anggota/riwayat`         | Riwayat gabungan per bulan, cari dan filter     |
| `/anggota/simpanan`        | Saldo Pokok/Wajib/Sukarela, transaksi terbaru   |
| `/anggota/simpanan/tambah` | Setoran dengan bukti transfer (maks 10 MB)      |
| `/anggota/simpanan/tarik`  | Penarikan sukarela, wajib PIN                   |
| `/anggota/pinjaman`        | Pinjaman aktif, jadwal, ajukan baru, pelunasan  |
| `/anggota/akun`            | Profil, rekening bank, dokumen, PIN, kata sandi |

Middleware mengarahkan `MEMBER` ke `/anggota` dan memblokir `/dashboard/*`. Layout `/anggota` memanggil `requireMemberSession()`, yang menuntut izin `member.portal` dan `memberId` pada sesi.

## Isolasi Data

- `memberId` dan `memberNip` diisi ke sesi saat login dari tabel `members` (email cocok dan status `AKTIF`).
- Semua Server Action di `src/features/member-portal/actions.ts` memakai `requireMemberSession()` dan hanya membaca `session.memberId`, tidak pernah menerima `memberId` dari form.
- `/api/storage/presign` untuk role `MEMBER` hanya mengizinkan kunci objek milik `memberId` sendiri.

## PIN Transaksi 6 Digit

- Disimpan sebagai hash bcrypt di `members.pin_hash`.
- Wajib untuk: tarik simpanan, ajukan pinjaman, pelunasan dipercepat.
- Atur atau ubah di Akun, diverifikasi dengan PIN lama atau kata sandi akun.
- Biometric (WebAuthn) belum ada pada rilis ini.

## Aturan Bisnis di Portal

- Penarikan hanya dari Simpanan Sukarela terkonfirmasi, dikurangi penarikan yang masih berjalan. Pokok dan Wajib hanya dicairkan saat penutupan keanggotaan.
- Pinjaman: bunga dari pengaturan (maks 24%), batas cicilan 40% gaji (DSR) termasuk cicilan berjalan, batas BMPP dan rasio kas, satu pengajuan menunggu pada satu waktu.
- Semua pengajuan berstatus `PENDING` dan menunggu approval pengurus. Jurnal otomatis terbentuk setelah pengurus mengonfirmasi.

## Skema Tambahan

- `members`: `phone`, `address`, `marital_status`, `religion`, `pin_hash`.
- `member_bank_accounts`: banyak rekening per anggota, satu utama.
- `member_documents`: dokumen pendukung (kunci objek S3, status verifikasi).
- `savings_transactions.transfer_proof_ref`: referensi bukti transfer.
- Role `MEMBER` dan izin `member.portal` pada seed.

## PWA

- `src/app/manifest.ts`: `display: standalone`, warna tema Sundawa.
- `src/app/api/pwa-icon/route.tsx`: ikon PNG dinamis (192, 512, maskable).
- `public/sw.js`: cache aset statis saja. Halaman terautentikasi, Server Action, dan API tidak di-cache.
- Pemasangan: Chrome Android (Install App) dan Safari iOS (Add to Home Screen), keduanya butuh HTTPS.
