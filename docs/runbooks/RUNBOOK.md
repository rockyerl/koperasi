# OPERATIONAL RUNBOOK: SUNDAWA Next.js Starter

---

## 1. Local Development Bootstrap

Langkah cepat menjalankan aplikasi di mesin lokal developer:

```bash
# 1. Kloning repositori & salin berkas environment
cp .env.example .env

# 2. Instal dependensi
pnpm install

# 3. Sinkronisasi skema database SQLite lokal
pnpm db:push

# 4. Jalankan seeder untuk mengisi data awal (role, menu dinamis, pengguna demo)
pnpm db:seed

# 5. Jalankan server pengembangan
pnpm dev
```

Buka peramban di `http://localhost:3000`.

---

## 2. Kredensial Pengujian Bawaan (Demo)

| Role            | Email                   | Password       | Hak Akses Sidebar                              |
| --------------- | ----------------------- | -------------- | ---------------------------------------------- |
| **Super Admin** | `superadmin@sundawa.id` | `Password123!` | Dashboard, Laporan, Pengguna, Role & Hak Akses |
| **Admin**       | `admin@sundawa.id`      | `Password123!` | Dashboard, Laporan, Pengguna, Lihat Role       |
| **Staff**       | `staff@sundawa.id`      | `Password123!` | Dashboard, Laporan (Pengguna & Role dibatasi)  |

---

## 3. Prosedur Perubahan Skema Database (DBSET-02, DB-16)

Jika Anda menambahkan tabel atau kolom baru di `src/db/schema.ts`:

1. **Lingkungan Lokal:**
   ```bash
   pnpm db:push
   ```
2. **Generasi Berkas Migrasi untuk Produksi:**
   ```bash
   pnpm db:generate
   ```
   Berkas migrasi SQL ber-versi akan tersimpan di direktori `./drizzle`.
3. **Melihat isi database via Web GUI:**
   ```bash
   pnpm db:studio
   ```

---

## 4. Disaster Recovery & Backup (DBSET-10, DB-18)

- **Database SQLite / LibSQL:**
  - Backup berkas `local.db` secara berkala sebelum pembaruan besar:
    ```bash
    sqlite3 local.db ".backup 'backup_$(date +%Y%m%d_%H%M%S).db'"
    ```
  - Untuk lingkungan produksi yang menggunakan Turso / PostgreSQL, ikuti prosedur automated point-in-time recovery (PITR) sesuai cloud provider.

---

## 5. Pembaruan Operasional SIKO

**Akun demo terbaru** (hanya development, ganti sebelum production):

| Peran       | Login                   | Kata sandi     | Catatan                                     |
| ----------- | ----------------------- | -------------- | ------------------------------------------- |
| Anggota     | NIP `0020110704`        | `Password123!` | PIN transaksi `123456`, masuk ke `/anggota` |
| Super Admin | `superadmin@sundawa.id` | `Password123!` | `/dashboard`                                |
| Pengurus    | `admin@sundawa.id`      | `Password123!` | `/dashboard`                                |
| Staf        | `staff@sundawa.id`      | `Password123!` | `/dashboard`                                |

**Skema dan seed.** Setelah mengubah `src/db/schema.ts`, jalankan `pnpm db:push`. Perubahan yang menghapus tabel atau kolom memerlukan konfirmasi Tech Lead. `pnpm db:seed` mereset data demo, jangan dijalankan pada database berisi data anggota sungguhan.

**Database cloud.** Isi `DATABASE_URL` dan `DATABASE_AUTH_TOKEN` (Turso). Backup dan pemulihan mengikuti fitur point-in-time recovery Turso.

**Deploy ke Vercel.** Ikuti [DEPLOYMENT.md](../DEPLOYMENT.md): daftar environment variable, langkah, dan checklist production.

**Troubleshooting.**

- Login anggota ditolak "belum diaktivasi": gunakan tab Aktivasi Undangan di `/login`.
- Unggah berkas hanya mencatat nama: konfigurasi Object Storage belum diisi.
- PIN belum diatur: anggota mengaturnya di Akun, Pengaturan PIN.
- Error `Attempted to call ... from the server`: fungsi helper dipanggil dari server tetapi berada di berkas `"use client"`. Pindahkan ke modul netral, contoh `src/features/member-portal/format.ts`.
