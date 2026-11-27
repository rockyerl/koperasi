# Deployment (Vercel, Turso, Neon)

## Environment Variable

Isi di Vercel, Project Settings, Environment Variables (Production). Nilai rahasia jangan di-commit.

| Variabel                         | Wajib        | Keterangan                                           |
| -------------------------------- | ------------ | ---------------------------------------------------- |
| `DATABASE_URL`                   | Ya           | `libsql://<db>.turso.io`                             |
| `DATABASE_AUTH_TOKEN`            | Ya           | Token Turso                                          |
| `AUTH_SECRET`                    | Ya           | Acak minimal 32 karakter (`openssl rand -base64 32`) |
| `NEXT_PUBLIC_APP_URL`            | Ya           | URL publik aplikasi                                  |
| `NEON_AUTH_BASE_URL`             | Untuk SSO    | Base URL Neon Auth                                   |
| `NEON_AUTH_JWKS_URL`             | Untuk SSO    | Base URL ditambah `/.well-known/jwks.json`           |
| `NEON_AUTH_COOKIE_SECRET`        | Untuk SSO    | Acak minimal 32 karakter                             |
| `AWS_ENDPOINT_URL_S3`            | Untuk unggah | Endpoint Neon Object Storage                         |
| `AWS_ACCESS_KEY_ID`              | Untuk unggah | Kunci akses                                          |
| `AWS_SECRET_ACCESS_KEY`          | Untuk unggah | Kunci rahasia                                        |
| `AWS_REGION`                     | Untuk unggah | `ap-southeast-1`                                     |
| `S3_BUCKET_NAME`                 | Untuk unggah | Default `assets`                                     |
| `NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS` | Tidak        | Biarkan `false` di production                        |

Tanpa konfigurasi Neon Auth, login memakai tabel `users` di database. Tanpa Object Storage, unggah hanya mencatat nama berkas.

## Langkah

1. Buat database Turso, lalu isi `DATABASE_URL` dan `DATABASE_AUTH_TOKEN`.
2. Dari lokal dengan `.env` yang sama: `pnpm db:push` lalu `pnpm db:seed`.
3. Impor repo ke Vercel, isi variabel di atas, deploy.
4. Tambahkan domain Vercel ke trusted domains di Neon Auth agar callback `/api/auth/bridge` berfungsi.
5. Uji login anggota dan pengurus, lalu uji pemasangan PWA dari HP.

## Checklist Production

- Ganti atau nonaktifkan akun demo (`Password123!`, PIN `123456`).
- Rotasi semua token yang pernah dibagikan di luar `.env`.
- Pastikan `.env` tidak masuk git (`.gitignore` sudah mengecualikan `.env*` kecuali `.env.example`).
- Jalankan `pnpm check`, `pnpm skills:validate`, dan `pnpm build` sebelum rilis.
- Seed bersifat deterministik dan mereset data demo. Jangan jalankan ulang pada database yang berisi data anggota sungguhan.
