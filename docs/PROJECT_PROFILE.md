# PROJECT PROFILE: SIKO KSP Sundawa

**Document ID:** PROJ-SIKO-KSP-001  
**Klasifikasi:** Aplikasi koperasi simpan pinjam satu cabang dengan akses multi-peran  
**Versi:** 2.0.0  
**Tanggal:** 27 November 2026  
**Status:** Siap rilis produksi, menunggu tinjauan independen

---

## 1. Kepemilikan dan Tata Kelola

- **Product Owner:** Pengurus Koperasi
- **Technical Lead:** Engineering Lead, SUNDAWA
- **Security Owner:** AppSec dan DevSecOps Lead
- **Pengguna:** Pengurus dan staf (backoffice), anggota koperasi (Portal PWA)

---

## 2. Ruang Lingkup

- **Backoffice (`/dashboard`):** simpanan, pinjaman, approval, master data, akuntansi SAK EP otomatis, pelaporan, RBAC dinamis.
- **Portal Anggota PWA (`/anggota`):** beranda, riwayat, simpanan (tambah/tarik), pinjaman (simulasi, pengajuan, pelunasan dipercepat), akun (profil, rekening bank, dokumen, PIN 6 digit, kata sandi).
- **Satu login, dua portal:** role `MEMBER` diarahkan ke `/anggota`, role lain ke `/dashboard`.
- **Di luar lingkup rilis ini:** Dark Mode, Biometric/Passkey, notifikasi push, reset PIN mandiri, multi-cabang.

---

## 3. Stack Teknologi

| Layer     | Teknologi                                                  |
| --------- | ---------------------------------------------------------- |
| Framework | Next.js 16 (App Router), React 19, TypeScript strict       |
| Database  | Drizzle ORM + LibSQL (Turso cloud, SQLite lokal untuk dev) |
| Auth      | Neon Auth (Better Auth, EdDSA JWKS) dan sesi Jose HS256    |
| Storage   | Neon Object Storage (S3, bucket privat `assets`)           |
| UI        | Tailwind CSS 4, Lucide, palet Sundawa                      |
| Validasi  | Zod                                                        |
| Kualitas  | ESLint, Prettier, Vitest                                   |
| Hosting   | Vercel                                                     |

---

## 4. Target Non-Fungsional

- **Keamanan:** OWASP Top 10 dan ASVS Level 2 sebagai acuan, otorisasi di server, isolasi data per anggota.
- **Integritas keuangan:** jurnal otomatis seimbang, jadwal angsuran tanpa selisih rupiah, maker-checker pada approval.
- **Kinerja:** agregasi per anggota berbatas O(baris anggota), agregasi global lewat SQL `GROUP BY`.
- **Aksesibilitas:** target WCAG 2.2 AA (kontras diuji otomatis, fokus terlihat, dialog ber-ARIA). Belum ada audit independen.
- **Privasi:** UU PDP, yaitu masking NIK dan rekening, persetujuan PDP, URL dokumen berumur pendek.
