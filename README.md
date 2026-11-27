# SIKO KSP Sundawa

Aplikasi Koperasi Simpan Pinjam (satu cabang) berbasis Next.js 16. Satu codebase melayani dua portal:

- **Backoffice Pengurus** (`/dashboard`): simpanan, pinjaman, approval, master data, akuntansi SAK EP otomatis, laporan, dan RBAC.
- **Portal Anggota PWA** (`/anggota`): aplikasi mobile yang bisa dipasang di layar utama HP tanpa APK (beranda, riwayat, simpanan, pinjaman, akun).

Mengikuti **SUNDAWA Code Setup Standards** dan **SUNDAWA AI Engineering Skills Pack v1.1.0**.

---

## Fitur Utama

### Portal Anggota (PWA)

- Login dengan **Nomor Anggota (NIP) atau email**, aktivasi undangan, dan Google SSO (Neon Auth).
- Beranda saldo (Pokok, Wajib, Sukarela, pinjaman aktif), riwayat transaksi per bulan dengan pencarian dan filter.
- Tambah simpanan dengan unggah bukti transfer, tarik simpanan sukarela, ajukan pinjaman dengan simulasi cicilan, pelunasan dipercepat.
- Akun: data pribadi, multi-rekening bank, dokumen pendukung, kata sandi, dan **PIN transaksi 6 digit**.
- Installable: `manifest.webmanifest`, ikon dinamis `192/512`, dan service worker (hanya aset statis, tidak menyimpan halaman terautentikasi).

### Backoffice

- Simpanan Pokok/Wajib/Sukarela, SHU, pinjaman FLAT/EFEKTIF dengan jadwal angsuran penuh, approval, pencairan, pelunasan dipercepat.
- Akuntansi otomatis: jurnal, buku besar, neraca saldo, laba rugi, neraca, perubahan ekuitas, arus kas metode langsung, CKPN.
- Payroll HRD (CSV), kalkulator SHU RAT, penyelesaian keluar anggota, e-Bupot PPh Final.
- Dynamic RBAC, audit log, maker-checker.

### Kepatuhan

- Permenkop UKM No. 8/2023 (plafon bunga 24%, BMPP, rasio kas), Permenkop UKM No. 2/2024 dan SAK EP, PP No. 15/2009 (PPh Final), UU PDP No. 27/2022. Detail di [docs/COMPLIANCE.md](docs/COMPLIANCE.md).

---

## Stack

| Layer     | Teknologi                                              |
| --------- | ------------------------------------------------------ |
| Framework | Next.js 16 (App Router, Turbopack), React 19           |
| Database  | Drizzle ORM + LibSQL (Turso cloud, atau `file:` lokal) |
| Auth      | Neon Auth (Better Auth, EdDSA JWKS) + sesi Jose HS256  |
| Storage   | Neon Object Storage (S3 kompatibel, bucket privat)     |
| UI        | Tailwind CSS 4, Lucide, palet Sundawa                  |
| Validasi  | Zod                                                    |
| Test      | Vitest (17 suite, 68 tes)                              |

---

## Mulai Cepat

Prasyarat: Node.js >= 20 dan pnpm.

```bash
cp .env.example .env     # isi nilai sesuai docs/DEPLOYMENT.md
pnpm install
pnpm db:push             # sinkron skema
pnpm db:seed             # role, menu, akun demo, data contoh
pnpm dev                 # http://localhost:3000
```

Tanpa konfigurasi cloud, aplikasi memakai SQLite lokal (`DATABASE_URL=file:local.db`). Neon Auth dan Object Storage bersifat opsional saat pengembangan.

### Akun demo (hanya lingkungan pengembangan)

| Peran       | Login                   | Kata sandi     | Catatan                |
| ----------- | ----------------------- | -------------- | ---------------------- |
| Anggota     | NIP `0020110704`        | `Password123!` | PIN transaksi `123456` |
| Super Admin | `superadmin@sundawa.id` | `Password123!` | Akses penuh            |
| Pengurus    | `admin@sundawa.id`      | `Password123!` | Approval dan buku      |
| Staf        | `staff@sundawa.id`      | `Password123!` | Operasional            |

Tombol isi otomatis di halaman login hanya tampil di development, atau jika `NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS=true`. Ganti atau hapus akun demo sebelum production.

---

## Perintah

| Perintah                                     | Fungsi                                          |
| -------------------------------------------- | ----------------------------------------------- |
| `pnpm dev` / `build` / `start`               | Server pengembangan, build, dan server produksi |
| `pnpm check`                                 | `format:check`, `lint`, `typecheck`, `test`     |
| `pnpm format`                                | Rapikan kode dengan Prettier                    |
| `pnpm db:push` / `generate` / `migrate`      | Skema database (Drizzle Kit)                    |
| `pnpm db:seed` / `db:studio`                 | Isi data contoh / buka Drizzle Studio           |
| `pnpm skills:validate`                       | Validasi 13 skill, skema, dan tata kelola       |
| `pnpm governance:evaluate`, `gates:evaluate` | Evaluasi gerbang tata kelola                    |

Sebelum menyelesaikan perubahan, jalankan `pnpm check` dan `pnpm skills:validate`.

---

## Struktur Proyek

```text
src/
  app/                # Routing: /login, /dashboard/*, /anggota/*, /api/*, manifest.ts
  features/           # Vertical slice: auth, savings, loans, approvals, accounting,
                      #   master, settings, users, roles, member-portal
  shared/             # Komponen UI bersama (modal, tabel, pwa-register)
  lib/                # auth (session, context, jwks), storage (S3), audit, utils
  db/                 # schema.ts, seed.ts, koneksi LibSQL
public/sw.js          # Service worker PWA
docs/                 # Dokumentasi (lihat di bawah)
.agents/              # Skills Pack dan tata kelola SUNDAWA
tests/unit/           # Vitest
```

---

## Dokumentasi

| Dokumen                                                                      | Isi                                           |
| ---------------------------------------------------------------------------- | --------------------------------------------- |
| [docs/PROJECT_PROFILE.md](docs/PROJECT_PROFILE.md)                           | Profil proyek, ruang lingkup, stack, NFR      |
| [docs/MEMBER_PWA.md](docs/MEMBER_PWA.md)                                     | Arsitektur dan alur Portal Anggota PWA        |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)                                     | Environment variable, Turso, Neon, Vercel     |
| [docs/COMPLIANCE.md](docs/COMPLIANCE.md)                                     | Pemetaan regulasi ke fitur                    |
| [docs/architecture/ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md)       | Arsitektur sistem                             |
| [docs/security/SECURITY_GUIDELINES.md](docs/security/SECURITY_GUIDELINES.md) | Kebijakan keamanan                            |
| [docs/runbooks/RUNBOOK.md](docs/runbooks/RUNBOOK.md)                         | Operasional dan pemulihan                     |
| [docs/DESIGN.md](docs/DESIGN.md)                                             | Palet Sundawa, kontras WCAG, aturan anti-slop |

---

## Keamanan

1. Rahasia hanya di `.env` (di-ignore git). Jangan tempel token ke chat, issue, atau commit.
2. Otorisasi selalu di server: `requirePermission` untuk backoffice, `requireMemberSession` untuk portal anggota. Setiap query anggota dibatasi `session.memberId`.
3. Password dan PIN di-hash dengan bcrypt. Dokumen privat diakses lewat URL presigned berumur pendek dengan audit log.
4. Gerbang anti-slop otomatis: tanpa warna indigo/purple/violet, ikon Sparkles, atau em-dash di `src/`.
5. Tidak ada klaim sertifikasi mandiri (ISO, COBIT, WCAG). Penilaian akhir oleh reviewer independen.

---

## Pemeliharaan

- **Owner:** Engineering Lead, SUNDAWA
- **Lisensi:** Proprietary, hak cipta internal SUNDAWA
