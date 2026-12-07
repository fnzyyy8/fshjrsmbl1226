# JARS Mobile

Aplikasi React Native (Expo SDK 58, Expo Router) untuk petugas lapangan JARS.
Backend: API `/api/v1` di repo **aergas**. Dokumentasinya ada di `aergas/docs/API-MOBILE.md`.

Panduan lengkap (setup, struktur, aturan kode, cara menambah fitur, build APK, troubleshooting):
**[PROJECT_DIRECTION.md](PROJECT_DIRECTION.md)**.

## Menjalankan

```bash
npm install
npx expo start          # scan QR dengan Expo Go (HP dan laptop di Wi-Fi yang sama)
npx expo start --web    # preview di browser
```

Server API:
- Tanpa konfigurasi, app memakai `http://<IP laptop yang menjalankan Expo>:8000`. Jalankan Laravel dengan `php artisan serve --host=0.0.0.0 --port=8000`.
- Untuk server lain, salin `.env.example` ke `.env.local`, isi `EXPO_PUBLIC_API_URL`, lalu restart Expo.

## Struktur

| Path | Isi |
|---|---|
| `src/app/_layout.tsx` | Root Stack dan penjaga login (`Stack.Protected`) |
| `src/app/login.tsx` | Halaman login (desain sama dengan web) |
| `src/app/(app)/_layout.tsx` | Drawer (sidebar) untuk semua halaman setelah login |
| `src/app/(app)/index.tsx` | Menu "Pilih Modul Input" (kartu modul dari `GET /auth/me`) |
| `src/app/(app)/profile.tsx` | My Profile |
| `src/app/(app)/page/[key].tsx` | Daftar data Calon Pelanggan/SK/SR/Gas In (menyusul) |
| `src/app/module/[key].tsx` | Halaman form modul (menyusul) |
| `src/components/sidebar.tsx` | Isi sidebar |
| `src/lib/sidebar.ts` | Menu sidebar per role, aturannya mengikuti `sidebar.blade.php` di web |
| `src/lib/api.ts` | Klien API dan tipe data |
| `src/lib/auth.tsx` | State login, token di SecureStore |
| `src/constants/brand.ts` | Warna brand JARS |

Daftar modul di menu dikirim server (`user.modules`), sama persis dengan halaman "Pilih Modul" di web.
Modul dengan `mobile: false` (Jalur) tampil dengan label "Tersedia di versi web".

Menu sidebar yang belum ada di app (Dashboard, HSE, Jalur, approval, Tugas Anda) ditandai ikon ↗ dan dibuka di versi web.

Sebelum selesai, jalankan `npx tsc --noEmit` dan `npx expo lint`.
