# PROJECT DIRECTION — JarsByJargas (JARS Mobile)

Panduan kerja aplikasi mobile JARS untuk developer, termasuk saat bekerja **tanpa AI**.
Isinya: cara setup, cara menjalankan, struktur folder, alur aplikasi, aturan menulis kode,
cara menambah fitur, cara build APK, dan solusi masalah yang sudah pernah terjadi.

> Ringkas: aplikasi ini adalah **Expo (React Native) + Expo Router + TypeScript**.
> Semua data berasal dari **API Laravel di repo `aergas`** (`/api/v1`, token Sanctum).
> Aplikasi tidak punya database sendiri; yang disimpan di HP hanya token login, draft form, dan antrean data offline.

---

## Daftar isi

1. [Gambaran sistem](#1-gambaran-sistem)
2. [Teknologi dan versi](#2-teknologi-dan-versi)
3. [Setup pertama kali](#3-setup-pertama-kali)
4. [Menjalankan aplikasi sehari-hari](#4-menjalankan-aplikasi-sehari-hari)
5. [Struktur folder](#5-struktur-folder)
6. [Alur aplikasi](#6-alur-aplikasi)
7. [Konsep inti di `src/lib`](#7-konsep-inti-di-srclib)
8. [Aturan menulis kode](#8-aturan-menulis-kode)
9. [Resep: menambah fitur](#9-resep-menambah-fitur)
10. [Sisi server (aergas)](#10-sisi-server-aergas)
11. [Identitas aplikasi, ikon, dan splash](#11-identitas-aplikasi-ikon-dan-splash)
12. [Build APK dan rilis](#12-build-apk-dan-rilis)
13. [Git dan commit](#13-git-dan-commit)
14. [Troubleshooting](#14-troubleshooting)
15. [Checklist sebelum selesai](#15-checklist-sebelum-selesai)
16. [Yang belum dikerjakan (roadmap)](#16-yang-belum-dikerjakan-roadmap)

---

## 1. Gambaran sistem

```
┌────────────────────┐   HTTPS/HTTP + Bearer token   ┌──────────────────────────┐
│  HP petugas        │ ────────────────────────────▶ │  aergas (Laravel 13)     │
│  JarsByJargas      │   /api/v1/...                 │  routes/api.php          │
│  (Expo / RN)       │ ◀──────────────────────────── │  Sanctum + MySQL         │
└────────────────────┘          JSON                 └──────────────────────────┘
        │
        ├─ SecureStore : token login (jars.auth.token)
        └─ Folder app  : antrean offline (offline-queue/queue.json + salinan foto)
```

- Pengguna utama: **calon pelanggan (customer_inputer), SK, SR, Gas In**, plus tracer/admin.
- Fitur yang hanya ada di web (approval, PDF, Jalur, Dashboard, HSE, Tugas Anda) dibuka di browser
  dari sidebar (ikon ↗), tidak dibuat ulang di aplikasi.
- Aturan bisnis (validasi, role, scope proyek, status) **ada di server**. Aplikasi tidak menduplikasi aturan itu;
  aplikasi cukup menampilkan pesan error dari server.

---

## 2. Teknologi dan versi

| Bagian | Paket | Catatan |
|---|---|---|
| Framework | `expo` ~58, `react-native` 0.88, `react` 19.3 | React Compiler aktif (`experiments.reactCompiler`) |
| Navigasi | `expo-router` ~58 | Routing berbasis file di `src/app`, `typedRoutes` aktif |
| Sidebar | `expo-router/drawer` | **Jangan** install `@react-navigation/drawer` terpisah (bentrok) |
| Bahasa | TypeScript 6, `strict: true` | Alias `@/` = `src/`, `@/assets/` = `assets/` |
| Ikon | `@expo/vector-icons/FontAwesome6` | Nama ikon sama dengan web (`fa-fire` → `fire`) |
| Gambar | `expo-image` | Mendukung header (dipakai untuk gambar broadcast ber-token) |
| Token | `expo-secure-store` | Web preview memakai `localStorage` |
| Izin & perangkat | `expo-camera`, `expo-image-picker`, `expo-location`, `expo-media-library` | Lihat `src/lib/permissions.ts` |
| Offline | `expo-file-system`, `expo-network` | Lihat `src/lib/offline-queue.ts` |
| UI | `@gluestack-ui/core` + `nativewind` v5 + `tailwindcss` v4 | Komponen di `components/ui/` (tambah dengan `npx gluestack-ui@latest add <nama>`) |
| HTTP | `axios` | Satu klien di `src/services/api.ts` (token otomatis, error → `ApiError`) |
| Sesi login | `zustand` | `src/stores/auth.ts` → `useAuth()` |
| Data server | `@tanstack/react-query` | Cache, loading, pull-to-refresh, retry, refetch saat online lagi (bagian 9.4) |
| Daftar panjang | `@shopify/flash-list` | Pengganti `FlatList` (props sama) |
| Form | `react-hook-form` | `FormTextField` + `applyApiErrors()` (bagian 9.5) |
| Keyboard | `react-native-keyboard-controller` | `KeyboardAwareScrollView` untuk form panjang |
| Lint | `eslint-config-expo` | Termasuk aturan React Compiler (lihat bagian 8) |

Minimum Android: **7.0 (API 24)**. HP keluaran 2019 aman.

Versi tool yang dipakai saat dibuat: Node **22**, npm **11**.

---

## 3. Setup pertama kali

### 3.1 Software yang dibutuhkan

1. **Node.js 22 LTS** dan npm.
2. **Git**.
3. **Expo Go** di HP Android (Play Store) — untuk mencoba di HP asli.
4. **Android Studio** (opsional, untuk emulator dan build lokal):
   - SDK Manager → install *Android SDK Platform* terbaru dan *Android SDK Platform-Tools*.
   - Device Manager → buat emulator (yang dipakai selama ini: **Pixel_5, Android 11**).
   - Set environment variable (Windows, level user):
     - `ANDROID_HOME` = `C:\Users\<user>\AppData\Local\Android\Sdk`
     - Tambahkan ke `Path`: `%ANDROID_HOME%\platform-tools` dan `%ANDROID_HOME%\emulator`
5. Backend **aergas** bisa jalan di laptop (PHP, Composer, MySQL/Docker). Lihat bagian 3.3.

### 3.2 Install proyek mobile

```powershell
cd "D:\03. Farhan - 2026\Fullstack Project\jars-mobile"
npm install
Copy-Item .env.example .env.local
```

Isi `.env.local`:

```env
# Port Laravel di laptop. Host dipilih otomatis:
#   web → localhost, emulator Android → 10.0.2.2, HP asli → IP laptop dari Expo
EXPO_PUBLIC_API_PORT=8001

# Server tetap (staging/produksi). Jika diisi, mengalahkan pengaturan di atas.
# EXPO_PUBLIC_API_URL=https://jars.example.com
```

> Variabel `EXPO_PUBLIC_*` dibaca saat Metro start. **Setelah mengubah `.env.local`, restart `npx expo start`.**

### 3.3 Menjalankan backend aergas di laptop

Di laptop ini MySQL berjalan di Docker (container `jars-db`, port **3307**) dan port 8000 dipakai Docker/WSL,
jadi Laravel dijalankan di **8001**:

```powershell
cd "D:\03. Farhan - 2026\Fullstack Project\aergas"
$env:DB_HOST="127.0.0.1"; $env:DB_PORT="3307"; php artisan serve --host=0.0.0.0 --port=8001
```

- `--host=0.0.0.0` wajib agar HP/emulator bisa mengakses laptop.
- Migrasi tabel token (sekali saja): `php artisan migrate` (tabel `personal_access_tokens`).
- Cek cepat: buka `http://localhost:8001/api/v1/auth/me` → harus balas JSON `401 Unauthenticated`.

### 3.4 Agar HP asli bisa terhubung

1. HP dan laptop di **Wi-Fi yang sama**.
2. Profil jaringan Wi-Fi Windows = **Private** (bukan Public).
3. Windows Firewall mengizinkan `php.exe` dan `node.exe` (muncul prompt saat pertama jalan; pilih Allow).
4. Tes dari browser HP: `http://<IP-laptop>:8001/api/v1/auth/me` → harus muncul JSON.
   IP laptop bisa dilihat dengan `ipconfig` (IPv4 Wi-Fi).

---

## 4. Menjalankan aplikasi sehari-hari

```powershell
npx expo start
```

Lalu di terminal Metro:

| Tombol | Aksi |
|---|---|
| `a` | Buka di emulator Android (emulator harus sudah menyala) |
| `w` | Buka di browser (preview web, terbatas: tanpa kamera/GPS/SecureStore) |
| `r` | Reload aplikasi |
| `j` | Buka debugger |
| scan QR | Buka di Expo Go di HP asli |

Menyalakan emulator tanpa membuka Android Studio:

```powershell
emulator -avd Pixel_5
```

Perintah pemeriksaan (wajib sebelum commit):

```powershell
npx tsc --noEmit
npx expo lint
```

Menambah paket: **selalu pakai `npx expo install <paket>`**, bukan `npm install`, agar versinya cocok dengan SDK.

---

## 5. Struktur folder

```
jars-mobile/
├── app.json                  # Identitas app: nama, package, ikon, splash, izin, plugin
├── package.json
├── tsconfig.json             # strict + alias @/ dan @/assets/
├── eslint.config.js
├── .env.example              # contoh konfigurasi API → salin ke .env.local (tidak di-commit)
├── PROJECT_DIRECTION.md      # dokumen ini
├── assets/images/
│   ├── icon.png                       # ikon app (1024, latar abu-abu)
│   ├── android-icon-foreground.png    # ikon adaptif Android (logo di area aman 66%)
│   ├── android-icon-background.png    # latar ikon adaptif (abu-abu #B3B3B3)
│   ├── android-icon-monochrome.png    # ikon tema Android 13+
│   ├── splash-icon.png                # splash: logo J (latar #072A40 di app.json)
│   ├── favicon.png                    # web
│   ├── jarvis-logo.png                # login: logo bertulisan JARVIS
│   ├── jarvis-mark.png                # layar loading dan cap foto: logo J
│   └── jarvis-sidebar.png             # sidebar: logo panjang
└── src/
    ├── app/                  # SETIAP FILE = SATU HALAMAN (Expo Router)
    │   ├── _layout.tsx               # Root: cek sesi (useAuth.restore), loading screen, penjaga login
    │   ├── login.tsx                 # Halaman login
    │   ├── work/[reff].tsx           # Kerja satu pelanggan: tab SK, SR, Gas In, TTD
    │   ├── create/[module].tsx       # Cari Reff ID, lalu buka /work/[reff]
    │   ├── signatures/[reff]/[baType].tsx  # Baca + tanda tangan satu BA (bisa berurutan)
    │   ├── module/[key].tsx          # Form modul (placeholder, layar penuh tanpa sidebar)
    │   └── (app)/                    # Grup halaman setelah login (punya sidebar)
    │       ├── _layout.tsx           # Drawer + OfflineSyncProvider + OfflineBanner + BroadcastPopup
    │       ├── index.tsx             # "Pilih Modul Input" (beranda)
    │       ├── profile.tsx           # My Profile
    │       ├── device.tsx            # Izin & Data Offline
    │       ├── customers.tsx         # Daftar calon pelanggan (/customers)
    │       ├── projects.tsx          # Daftar proyek (/projects, super admin)
    │       └── page/[key].tsx        # Placeholder daftar SK/SR/Gas In (belum dibuat)
    ├── components/           # Komponen UI yang dipakai ulang
    │   ├── app-providers.tsx         # Semua provider (gluestack, react-query, keyboard)
    │   ├── form-text-field.tsx       # Input teks yang terhubung ke react-hook-form
    │   ├── app-loading.tsx           # Layar loading pertama (logo JARS)
    │   ├── broadcast-popup.tsx       # Popup pengumuman aktif
    │   ├── module-card.tsx           # Kartu modul di beranda
    │   ├── offline-banner.tsx        # Bar status offline/antrean di bawah layar
    │   └── sidebar.tsx               # Isi sidebar
    ├── constants/
    │   └── brand.ts                  # Warna brand (sama dengan resources/css/app.css di web)
    ├── services/
    │   └── api.ts                    # Klien API (axios) + ApiError + tipe data dari server
    ├── stores/
    │   └── auth.ts                   # Store zustand: login, logout, sesi, useAuth()
    ├── storage/
    │   └── secure-storage.ts         # Penyimpanan token (SecureStore / localStorage di web)
    ├── domains/<nama>/       # Per fitur: api.ts, queries.ts, types.ts, components/ (contoh: projects, customers)
    └── lib/                  # Logika non-UI lainnya
        ├── query-client.ts           # Pengaturan cache react-query (retry, online, fokus aplikasi)
        ├── form.ts                   # applyApiErrors(): error 422 Laravel → field form
        ├── sidebar.ts                # Menu sidebar per role (cermin sidebar.blade.php)
        ├── permissions.ts            # Izin kamera/GPS/penyimpanan, ambil foto, ambil lokasi
        ├── offline-queue.ts          # Antrean data offline (disimpan di HP)
        └── offline-sync.tsx          # Kirim antrean otomatis saat online, useOfflineSync()
```

### Aturan nama file di `src/app`

| Pola | Arti | Contoh URL |
|---|---|---|
| `index.tsx` | halaman default folder | `/` |
| `profile.tsx` | halaman biasa | `/profile` |
| `[key].tsx` | parameter dinamis | `/page/sk` → `key = "sk"` |
| `(app)/` | grup — **tidak** muncul di URL, dipakai untuk layout bersama | `(app)/profile.tsx` → `/profile` |
| `_layout.tsx` | pembungkus semua halaman di folder itu | — |

Folder `src/app` **hanya** untuk halaman. Komponen dan logika taruh di `components/` atau `lib/`.

---

## 6. Alur aplikasi

### 6.1 Saat aplikasi dibuka

```
Splash native (app.json, latar #072A40 + logo)
  → src/app/_layout.tsx
      useAuth.getState().restore() membaca token dari SecureStore → GET /auth/me
      Selama memeriksa (min. 1,2 detik): <AppLoading/> (tampilan sama dengan splash)
  → token valid?    ya → (app)/index  "Pilih Modul"
                    tidak → login
```

Penjaga halaman memakai `Stack.Protected`:

```tsx
<Stack.Protected guard={!user}>  login  </Stack.Protected>
<Stack.Protected guard={!!user}> (app), module/[key] </Stack.Protected>
```

Tidak perlu `router.replace` manual setelah login/logout — begitu `user` berubah, router pindah sendiri.

### 6.2 Login

`login.tsx` → `signIn(username, password)` (`stores/auth.ts`) → `POST /auth/login`
→ token disimpan di SecureStore (`jars.auth.token`), `user` diisi → otomatis masuk ke beranda.
Token berlaku 30 hari. Jika server membalas 401/403 (token kedaluwarsa, akun nonaktif), sesi dihapus.

### 6.3 Setelah login (`(app)/_layout.tsx`)

- **Drawer/sidebar**: menu dibangun dari `user.active_roles` oleh `buildSidebar()` di `lib/sidebar.ts`.
  Item dengan `href` = halaman di app; item dengan `webPath` = dibuka di browser.
- **Beranda**: kartu modul dari `user.modules` (dikirim server, sama dengan halaman *Pilih Modul* di web).
- **OfflineSyncProvider**: memantau koneksi dan mengirim antrean offline.
- **OfflineBanner**: bar status di bawah layar bila offline / ada data tertunda / gagal.
- **BroadcastPopup**: cek pengumuman aktif saat masuk, saat app kembali ke depan, dan tiap 60 detik.

---

## 7. Konsep inti di `src/lib`

### 7.1 `services/api.ts` — memanggil server (axios)

```ts
import { apiRequest, ApiError } from '@/services/api';
import { useAuth } from '@/stores/auth';

const { token } = useAuth();

// GET
const res = await apiRequest<{ data: Customer[] }>('/customers', { token });

// POST JSON
await apiRequest('/customers', { method: 'POST', token, body: { nama_pelanggan: 'Budi' } });

// POST dengan file
const form = new FormData();
form.append('slot_type', 'pneumatic_start');
form.append('file', { uri: photo.uri, name: photo.fileName, type: photo.mimeType } as unknown as Blob);
await apiRequest(`/sk/${id}/photos/draft`, { method: 'POST', token, body: form });
```

Penanganan error:

```ts
try { ... } catch (e) {
  if (e instanceof ApiError) {
    e.status          // 0 = tidak ada koneksi, 401, 403, 422, 429, 500, ...
    e.message         // pesan siap tampil (Bahasa Indonesia dari server)
    e.fieldError('nama_pelanggan')  // pesan validasi per field (422)
  }
}
```

- Path ditulis **tanpa** `/api/v1` (sudah ditambahkan otomatis).
- Alamat server ditentukan oleh `resolveBaseUrl()` (lihat bagian 3.2). `API_BASE_URL` = alamat tanpa `/api`.
- **Tipe data dari server ditulis di `api.ts`** (`User`, `InputModule`, `Broadcast`, ...). Tambahkan tipe baru di sana.

### 7.2 `stores/auth.ts` — sesi login (zustand)

```ts
const { user, token, isLoading, signIn, signOut, refreshUser } = useAuth();
const token = useAuth((s) => s.token);        // ambil satu nilai saja (render ulang lebih sedikit)
useAuth.getState().token;                      // di luar komponen
```

- Tidak perlu provider. `restore()` dipanggil sekali di `src/app/_layout.tsx`.
- `signOut()` juga mengosongkan cache react-query, supaya data user sebelumnya tidak terlihat.

- `user.active_roles` → daftar role (`sk`, `sr`, `gas_in`, `customer_inputer`, `tracer`, `admin`, `super_admin`, ...).
- `user.modules` → modul yang boleh diinput.
- `user.projects` → proyek user (data otomatis difilter server per proyek).
- `refreshUser()` → muat ulang data user (dipakai pull-to-refresh di beranda).

### 7.3 `permissions.ts` — kamera, GPS, penyimpanan

```ts
import { ensurePermission, takePhoto, pickPhoto, getCurrentPosition, getStorageInfo } from '@/lib/permissions';

const photo = await takePhoto();          // minta izin kamera otomatis; null jika batal/ditolak
const fromGallery = await pickPhoto();    // photo picker Android (tanpa izin)
const pos = await getCurrentPosition();   // { latitude, longitude, accuracy, takenAt } | null
const ok = await ensurePermission('storage'); // 'camera' | 'location' | 'storage'
const space = getStorageInfo();           // { freeBytes, totalBytes, low }
```

- Minta izin **saat dibutuhkan** (ketika tombol foto ditekan), bukan semua di awal.
- Jika izin ditolak permanen, `ensurePermission` menampilkan dialog "Buka Pengaturan".
- Izin penyimpanan berbeda per versi Android (7–9: baca+tulis, 10–12: baca, 13+: foto). Sudah diurus di sana.
- Teks penjelasan izin (yang muncul di dialog sistem) diatur di `app.json` → `plugins`.

### 7.4 Draft form SK / SR / Gas In (`src/domains/drafts/`, `src/domains/work/`)

Semua form satu pelanggan ada di `/work/{reff}?tab=sk|sr|gas-in|ttd&step=data|material|photos`.

- **Simpan otomatis**: setiap isian dan foto langsung masuk draft di HP (`drafts/store.ts`, folder privat
  `form-drafts/`), online maupun offline. Nama, telepon, dan alamat pelanggan hanya di `secureStorage`.
- **Kirim otomatis** (`drafts/sync.ts`, `sync-runner.ts`): data dikirim setelah Data dan Material lengkap, lalu
  fotonya. Data yang sudah di tracer atau ditolak hanya dikirim lewat tombol "Kirim perbaikan".
- **Data berbeda**: bila server dan HP sama-sama berubah, pekerja memilih. Tidak ada yang ditimpa diam-diam.
- **Urutan**: draft dulu, baru tanda tangan. Tanda tangan di antrean punya `dependsOn` = kunci draftnya.
- **Tanda tangan**: pelanggan menandatangani semua BA yang siap, satu per satu dalam satu putaran
  (`ba-signatures/run.ts`). SK dan SR boleh lebih dulu, Gas In menyusul. Petugas setelah pelanggan.
- **Kunci**: setelah pelanggan tanda tangan, data dan semua foto terkunci. Hanya foto yang ditolak
  tracer/CGP yang bisa diganti. Hanya Super Admin yang membatalkan tanda tangan.
- Aturannya fungsi murni dengan tes: `node --import ./scripts/test-alias.mjs --test "src/**/*.test.ts"`.
  File yang dites hanya boleh `import type` dari `expo-*`, `react-native`, dan `@/services/api`.

### 7.5 `offline-queue.ts` + `offline-sync.tsx` — kerja tanpa sinyal

Untuk **kirim data** selain form SK/SR/Gas In (bagian 7.4), gunakan `sendOrQueue`:

```ts
import { sendOrQueue } from '@/lib/offline-queue';

const result = await sendOrQueue<{ data: SkData }>(token!, user!.id, {
  label: `SK ${reffId} – data material`,   // tampil di layar "Izin & Data Offline"
  method: 'POST',
  path: '/sk',
  fields: { reff_id_pelanggan: reffId, panjang_pipa_gl_medium_m: '3' }, // nilai string
  files: [{ field: 'file', uri: photo.uri, name: photo.fileName, type: photo.mimeType }],
});

if (result.queued) {
  // Tidak ada sinyal: data disimpan di HP, dikirim otomatis nanti.
} else {
  // Terkirim: result.data berisi balasan server.
}
```

Perilaku:

- Offline (`ApiError.status === 0`) → disimpan; error validasi (422) **tidak** diantrekan, langsung dilempar ke form.
- Disimpan di folder privat app; foto **disalin**, jadi aman walau dihapus dari galeri.
- Dikirim otomatis saat koneksi kembali, saat app dibuka lagi, dan tiap 30 detik selama ada antrean.
- Urutan dijaga (paling lama dulu). Berhenti di error jaringan/5xx agar urutan tidak rusak.
- Ditolak server (4xx) → status `failed`, user bisa kirim ulang/hapus di layar *Izin & Data Offline*.
- Antrean milik user pembuatnya; hanya dikirim dengan token user itu. Logout memberi peringatan jika ada sisa.
- `PUT` dengan file otomatis dikirim sebagai `POST` + `_method=PUT` (aturan Laravel).

Status di komponen:

```ts
const { isOnline, pendingCount, failedCount, syncing, items, syncNow } = useOfflineSync();
```

> Catatan: jika server sudah menerima data tetapi balasannya hilang (sinyal putus di tengah),
> data bisa terkirim dua kali. Server menolak duplikat SK/SR/Gas In per `reff_id` (unique),
> sehingga kiriman kedua masuk status `failed` — cukup dihapus.

### 7.6 `sidebar.ts` — menu per role

Mengikuti `aergas/resources/views/layouts/sidebar.blade.php`. Jika menu web berubah, sesuaikan `buildSidebar()`.

```ts
{ key: 'customers', label: 'Data Calon Pelanggan', icon: 'users', href: '/customers' }             // di app
{ key: 'tasks', label: 'Tugas Anda', icon: 'file-signature', webPath: '/tugas-anda' }               // buka web
```

---

## 8. Aturan menulis kode

### 8.1 Umum

- **TypeScript strict.** Hindari `any`; tulis tipe data server di `services/api.ts`.
- **Import pakai alias**: `@/services/api`, `@/components/...`, `@/assets/images/...`. Jangan `../../`.
- **Bahasa UI: Indonesia.** Bahasa komentar kode: bebas, konsisten per file.
- **Warna hanya dari `Brand`** (`@/constants/brand`). Jangan menulis kode warna baru tanpa menambahkannya ke `brand.ts`.
- **Gaya**: `StyleSheet.create` di bawah file. Bayangan pakai `boxShadow: '0 8px 20px rgba(...)'`.
- **Ikon**: `FontAwesome6`, nama sama dengan web tanpa awalan `fa-`.
- Teks yang bisa panjang: beri `numberOfLines` atau biarkan membungkus; uji di layar kecil (Android lama).
- Semua tombol: `accessibilityRole="button"` dan `accessibilityLabel` bila hanya ikon.

### 8.2 Aturan React Compiler (lint akan gagal jika dilanggar)

| ❌ Jangan | ✅ Ganti dengan |
|---|---|
| `setState(...)` langsung di badan `useEffect` | Set state di callback (setelah `await`, di listener, di `setTimeout`) |
| `useRef(x).current` dibaca/ditulis saat render | `const [x] = useState(() => nilaiAwal)` atau baca ref di effect/handler |
| Fungsi yang memanggil `setState` lalu dipanggil langsung dari effect | Pindahkan state ke store (`useSyncExternalStore`) atau set setelah `await` |

Contoh benar mengambil data saat layar dibuka:

```tsx
useEffect(() => {
  async function load() {
    const res = await apiRequest<{ data: Item[] }>('/items', { token });
    setItems(res.data);          // ✅ setelah await
  }
  load();
}, [token]);
```

### 8.3 Navigasi

```ts
import { router } from 'expo-router';
router.navigate('/profile');
router.navigate({ pathname: '/customers/[reff]', params: { reff: '00123456' } });
router.back();
```

`typedRoutes` aktif: salah tulis path = error TypeScript. Setelah menambah halaman baru,
**restart Metro** agar tipe route (`.expo/types/router.d.ts`) diperbarui.

---

## 9. Resep: menambah fitur

### 9.1 Halaman baru dengan sidebar

1. Buat `src/app/(app)/nama-halaman.tsx`:

   ```tsx
   import { StyleSheet, Text, View } from 'react-native';
   import { Brand } from '@/constants/brand';

   export default function NamaHalamanScreen() {
     return (
       <View style={styles.root}>
         <Text style={styles.title}>Judul</Text>
       </View>
     );
   }

   const styles = StyleSheet.create({
     root: { flex: 1, padding: 16 },
     title: { fontSize: 18, fontWeight: '700', color: Brand.slate900 },
   });
   ```

2. Daftarkan judul header di `src/app/(app)/_layout.tsx`:
   `<Drawer.Screen name="nama-halaman" options={{ title: 'Judul Header' }} />`
3. Tambahkan menu di `src/lib/sidebar.ts` (di `buildSidebar` sesuai role, atau `sidebarFooter`).
4. Restart Metro → `npx tsc --noEmit` → `npx expo lint`.

### 9.2 Halaman tanpa sidebar (layar penuh, tombol kembali)

Taruh di luar `(app)`, misal `src/app/sk/create.tsx`, lalu daftarkan di root `_layout.tsx`
**di dalam** `<Stack.Protected guard={!!user}>`:

```tsx
<Stack.Screen name="sk/create" options={{ title: 'Buat SK' }} />
```

### 9.3 Form lain yang mengirim data + foto (SK/SR/Gas In memakai draft, bagian 7.4)

1. Ambil definisi form dari server: `GET /modules/sk/form` (slot foto + field material).
2. Cek pelanggan: `GET /sk/by-reff/{reffId}` atau `GET /customers/validate-reff/{reffId}`.
3. Foto: `takePhoto()` + `getCurrentPosition()` untuk koordinat.
4. Kirim dengan `sendOrQueue(...)` (bagian 7.5), tampilkan pesan:
   - terkirim → "Data tersimpan"
   - `queued` → "Tidak ada sinyal. Data disimpan di HP dan dikirim otomatis."
   - `ApiError` 422 → tampilkan `e.fieldError(field)` di bawah input.

### 9.4 Mengambil data dari server (react-query)

Semua provider sudah dipasang di `src/components/app-providers.tsx`, dan pengaturan cache ada di
`src/lib/query-client.ts`. Untuk setiap domain, buat tiga file. Contoh lengkapnya ada di `src/domains/projects/`.

1. **`api.ts`**: fungsi yang memanggil server. Token tidak perlu dikirim, karena axios menambahkannya otomatis.

   ```ts
   export async function fetchProjects() {
       const res = await apiRequest<{ success: boolean, data: Project[] }>('/projects');
       return res.data;
   }
   ```

2. **`queries.ts`**: cache key dan hook.

   ```ts
   export const projectKeys = { all: ['projects'] as const, list: () => [...projectKeys.all, 'list'] as const };

   export function useProjects() {
       const token = useAuth((s) => s.token);
       return useQuery({ queryKey: projectKeys.list(), queryFn: () => fetchProjects(), enabled: !!token });
   }
   ```

   Untuk daftar yang berhalaman (`Paginated<T>`), pakai `useInfiniteQuery`. Contohnya di `src/domains/customers/queries.ts`.

3. **Komponen**: tinggal memakai hook-nya.

   ```tsx
   const { data, error, isPending, isRefetching, refetch } = useProjects();

   <FlashList data={data ?? []} renderItem={...} refreshing={isRefetching} onRefresh={refetch}
              ListEmptyComponent={<Text>{error?.message ?? 'Belum ada data'}</Text>} />
   ```

Untuk mengirim data, pakai `useMutation`, lalu segarkan daftarnya:

```ts
const queryClient = useQueryClient();
const save = useMutation({
    mutationFn: (body: ProjectForm) => apiRequest('/projects', { method: 'POST', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: projectKeys.all }),
});
```

- Retry otomatis hanya untuk error offline (status 0) dan error server (5xx). Error 401, 403, 404, dan 422 tidak diulang.
- Saat koneksi kembali, atau saat aplikasi kembali ke depan, data yang sudah basi (lebih dari 30 detik) dimuat ulang otomatis.
- Data yang harus tetap terkirim saat offline memakai draft (SK/SR/Gas In, bagian 7.4) atau `sendOrQueue` (bagian 7.5), bukan `useMutation`.

### 9.5 Form (react-hook-form + keyboard)

```tsx
type Form = { nama_proyek: string; kode_proyek: string };

const form = useForm<Form>({ defaultValues: { nama_proyek: '', kode_proyek: '' } });
const [formError, setFormError] = useState<string | null>(null);

const save = useMutation({
    mutationFn: (body: Form) => apiRequest('/projects', { method: 'POST', body }),
    onError: (e) => setFormError(applyApiErrors(e, form.setError)),   // 422 → pesan di bawah field
});

<KeyboardAwareScrollView bottomOffset={24}>            {/* from 'react-native-keyboard-controller' */}
    <FormTextField control={form.control} name="nama_proyek" label="Nama Proyek *"
                   rules={{ required: 'Nama proyek wajib diisi' }} />
    <FormTextField control={form.control} name="kode_proyek" label="Kode Proyek *" />
    {formError && <Text>{formError}</Text>}
    <Button onPress={form.handleSubmit((v) => save.mutate(v))} />
</KeyboardAwareScrollView>
```

- `FormTextField` (`src/components/form-text-field.tsx`): `UiTextField` yang sudah terhubung ke react-hook-form.
- `applyApiErrors()` (`src/lib/form.ts`): pesan validasi Laravel (422) tampil di field yang sesuai. Error lain dikembalikan sebagai satu pesan.
- Aturan validasi tetap ada di server. `rules` di form cukup untuk hal sederhana seperti field wajib.

### 9.6 Endpoint API baru

Lihat bagian 10.

### 9.7 Paket native baru

```powershell
npx expo install nama-paket
```

- Jika paket butuh izin/konfigurasi, tambahkan plugin-nya di `app.json` → `plugins`.
- Cek apakah paket didukung **Expo Go**. Jika tidak, harus memakai *development build* (bagian 12.3).
- Restart Metro.

---

## 10. Sisi server (aergas)

Repo: `D:\03. Farhan - 2026\Fullstack Project\aergas` · Dokumentasi endpoint: `aergas/docs/API-MOBILE.md`.

| File | Isi |
|---|---|
| `routes/api.php` | Semua route `/api/v1` (nama route `api.v1.*`) |
| `app/Http/Controllers/Api/AuthController.php` | login, me, logout (+ payload user) |
| `app/Http/Controllers/Api/ModuleController.php` | projects, definisi form modul, cari by reff |
| `app/Http/Controllers/Api/BroadcastController.php` | daftar broadcast aktif |
| `app/Http/Middleware/ForceJsonResponse.php` | semua respons API berbentuk JSON |
| `app/Http/Middleware/EnsureApiUserIsActive.php` | alias `api.active`: tolak user nonaktif/tanpa role |
| `app/Support/InputModules.php` | daftar modul (dipakai web *Pilih Modul* dan API) |
| `tests/Feature/Api/MobileApiTest.php` | test API mobile |

Endpoint utama (semua butuh `Authorization: Bearer <token>` kecuali login):

| Method | Path | Fungsi |
|---|---|---|
| POST | `/auth/login` | `username`, `password`, `device_name` → token |
| GET | `/auth/me` | data user, role, modul, proyek |
| POST | `/auth/logout` | cabut token |
| GET | `/projects`, `/projects/{id}/regions` | data bantu form |
| GET | `/modules/{sk\|sr\|gas-in}/form` | slot foto + field material |
| GET/POST | `/customers`, `/customers/{reff}`, `/customers/validate-reff/{reff}` | calon pelanggan |
| GET/POST/PUT | `/{sk\|sr\|gas-in}`, `/{modul}/{id}` | data modul |
| GET | `/{modul}/by-reff/{reff}` | cari data modul by reff |
| POST | `/{modul}/{id}/photos`, `/{modul}/{id}/photos/draft`, `/{modul}/photos/precheck` | foto |
| GET | `/broadcasts` · POST `/broadcasts/{id}/seen` · GET `/broadcasts/{id}/image` | pengumuman |

### Menambah endpoint

1. **Pakai ulang controller Web** jika sudah ada: controller web di aergas sudah membalas JSON saat
   `expectsJson()`; daftarkan di `routes/api.php` dengan middleware role yang **sama** dengan route web.
2. Jika butuh bentuk data khusus mobile, buat method di `app/Http/Controllers/Api/...`.
3. Tambah test di `tests/Feature/Api/MobileApiTest.php`, jalankan:

   ```powershell
   $env:DB_HOST="127.0.0.1"; $env:DB_PORT="3307"; $env:DB_USERNAME="root"; $env:DB_PASSWORD="<password-db-lokal>"; php vendor/bin/phpunit tests/Feature/Api
   ```

   (Test memakai database `aergas_testing`.)
4. Tambahkan tipe respons di `jars-mobile/src/services/api.ts`.
5. Perbarui `aergas/docs/API-MOBILE.md`.

---

## 11. Identitas aplikasi, ikon, dan splash

Semua di `app.json`:

| Kunci | Nilai | Catatan |
|---|---|---|
| `name` | `JarsByJargas` | Nama di bawah ikon HP |
| `android.package` / `ios.bundleIdentifier` | `com.jargas.jarsbyjargas` | **Tidak bisa diganti** setelah terbit di Play Store |
| `version` | `1.0.0` | Versi yang dilihat user |
| `android.versionCode` | `1` | **Naikkan +1 setiap upload** ke Play Store |
| `icon`, `android.adaptiveIcon` | file di `assets/images` | |
| plugin `expo-splash-screen` | latar `#072A40`, `splash-icon.png`, lebar 240 | Harus serasi dengan `components/app-loading.tsx` |
| `android.permissions` / `blockedPermissions` | kamera, lokasi, media | Mikrofon, lokasi latar belakang, audio, video **diblokir** |

Mengganti ikon/splash:

- Ikon: gambar 1024×1024. Untuk `android-icon-foreground.png`, logo harus di **66% tengah** (sisanya bisa terpotong).
- Splash: logo di dalam lingkaran ±66% kanvas agar tidak terpotong masker bulat Android 12+.
  Jika ukuran/warna splash diubah, ubah juga konstanta `CIRCLE`/`LOGO` dan warna di `app-loading.tsx`.
- Ikon, nama, dan splash **tidak terlihat di Expo Go** (Expo Go memakai ikonnya sendiri). Cek di hasil build.

---

## 12. Build APK dan rilis

Proyek ini memakai **Continuous Native Generation**: folder `android/` dan `ios/` **tidak** ada di repo,
dibuat otomatis dari `app.json` saat build. Jangan edit file native manual; ubah lewat `app.json`/plugin.

### 12.1 ⚠️ Wajib sebelum build untuk lapangan

- **Server harus HTTPS.** Build rilis Android menolak `http://` (cleartext). Expo Go masih mengizinkan http,
  jadi masalah ini baru muncul setelah build.
- Set alamat server di `.env.local` (atau env EAS): `EXPO_PUBLIC_API_URL=https://domain-jars-anda`.
  Nilai ini **dibakar ke dalam APK** saat build; mengubahnya butuh build ulang.

### 12.2 Build dengan EAS (disarankan, build di cloud Expo)

```powershell
npm install -g eas-cli
eas login
eas build:configure
```

Tambahkan profil APK di `eas.json` (untuk dibagikan langsung, bukan Play Store):

```json
{
  "build": {
    "preview": {
      "android": { "buildType": "apk" },
      "env": { "EXPO_PUBLIC_API_URL": "https://domain-jars-anda" }
    },
    "production": {
      "env": { "EXPO_PUBLIC_API_URL": "https://domain-jars-anda" }
    }
  }
}
```

```powershell
eas build -p android --profile preview      # APK untuk instal langsung
eas build -p android --profile production   # AAB untuk Play Store
```

### 12.3 Build lokal / development build

Butuh Android Studio + JDK 17.

```powershell
npx expo prebuild --platform android --clean   # membuat folder android/ dari app.json
npx expo run:android                            # development build di emulator/HP (USB debugging)
npx expo run:android --variant release          # build rilis lokal
```

Folder `android/` hasil prebuild boleh dihapus lagi; jangan di-commit kecuali tim memutuskan mengelola native manual.

### 12.4 Build APK rilis lokal di Windows (cara yang dipakai untuk v1.0.0)

Windows membatasi path ±250 karakter, dan path proyek ini (`D:\03. Farhan - 2026\Fullstack Project\...`) terlalu panjang
untuk kompilasi C++ React Native. Langkahnya:

1. Salin proyek ke folder pendek, mis. `C:\jb` (tanpa `.git`, `.expo`, folder build):
   `robocopy "<path jars-mobile>" C:\jb /E /XD .git .expo build .cxx`
2. Di `C:\jb`: `npx expo prebuild --platform android --clean`.
3. Pasang CMake baru (ninja di CMake 3.22.1 bawaan tidak mendukung path panjang):
   `%LOCALAPPDATA%\Android\Sdk\cmdline-tools\latest\bin\android.exe sdk install cmake/3.31.6`
4. Di `C:\jb\android\app\build.gradle`, di dalam blok `android { ... }`, tambahkan:
   `externalNativeBuild { cmake { version "3.31.6" } }` (ulangi setiap kali prebuild `--clean`).
5. Build dengan JDK Android Studio:
   ```bash
   cd /c/jb/android
   export JAVA_HOME="C:/Program Files/Android/Android Studio1/jbr" EXPO_PUBLIC_API_URL="https://jars.jargas-pgas.my.id" NODE_ENV=production
   ./gradlew assembleRelease
   ```
6. Hasil: `C:\jb\android\app\build\outputs\apk\release\app-release.apk` → salin ke `dist/JarsByJargas-<versi>.apk`
   (folder `dist/` di-gitignore).

APK ini ditandatangani **debug keystore**: bisa dipasang langsung di HP, tapi tidak untuk Play Store, dan
update versi berikutnya harus ditandatangani dengan kunci yang sama (build dari laptop yang sama) agar bisa menimpa
instalasi lama. Untuk Play Store buat keystore rilis sendiri atau pakai EAS.

### 12.5 Rilis versi baru

1. Naikkan `version` (mis. `1.0.1`) dan `android.versionCode` (+1) di `app.json`.
2. `npx tsc --noEmit` · `npx expo lint`.
3. Build, uji di HP Android lama (7–9) dan baru (13+): login, izin, foto, GPS, offline → online.
4. Commit dengan pesan `release: v1.0.1`.

### 12.6 Dua aplikasi di satu HP: live dan development

Langkah lengkap build dan update: [`DEPLOYMENT.md`](DEPLOYMENT.md).

`app.config.ts` membaca `APP_VARIANT`. Tanpa variabel itu config = `app.json` (aplikasi live). Dengan
`APP_VARIANT=development` (profil `development` di `eas.json`) jadi aplikasi terpisah:

| | Live | Development |
|---|---|---|
| Nama di HP | JarsByJargas | JARS Dev |
| Paket | `com.jargas.jarsbyjargas` | `com.jargas.jarsbyjargas.dev` |
| Scheme | `jarsmobile` | `jarsmobile-dev` |
| Server | `EXPO_PUBLIC_API_URL` (HTTPS produksi) | Laravel di laptop (IP laptop, port 8000) |
| Kode JS | dibakar di APK / update OTA | diambil dari Metro di laptop |
| Push | aktif (`google-services.json`) | aktif (`google-services.dev.json`, client `.dev` terdaftar di Firebase) |

Paket berbeda = dua aplikasi terpisah: data, antrean offline, dan login tidak bercampur. Keystore, nomor
versi (`appVersionSource: remote`), dan channel update EAS juga terpisah per paket/profil.

**Development build: kapan dibuat ulang**

Hanya bila ada perubahan native: paket native baru (`npx expo install` yang punya kode native), plugin atau
izin baru di `app.json`, atau naik versi SDK Expo. Perubahan kode di `src/` cukup Metro.

```powershell
npx eas-cli@latest env:list --environment development   # EXPO_PUBLIC_API_URL harus TIDAK ada
npx eas-cli@latest build --profile development --platform android
```

`google-services.dev.json` tidak di-commit (repo publik): EAS memakai variabel file `GOOGLE_SERVICES_DEV_JSON`
(environment `development`), Metro lokal memakai file di root proyek. Lihat `DEPLOYMENT.md` 2.1.

**Development: kerja sehari-hari**

1. Nyalakan aergas di laptop (`jars-app`, port 8000). HP dan laptop di Wi-Fi yang sama.
2. `$env:APP_VARIANT='development'; npx expo start` (tanpa `APP_VARIANT`, link Metro memakai scheme
   live dan tidak membuka JARS Dev).
3. Buka JARS Dev, pilih server Metro (atau scan QR). Login dengan akun di database lokal.

**Live: update dan build (otomatis di GitHub Actions)**

Aplikasi live = profil `preview`, channel `preview`. Jangan build/update live dari laptop; semuanya lewat
workflow di `.github/workflows/`:

| Workflow | Kapan jalan | Yang dilakukan |
|---|---|---|
| `ci.yml` | setiap PR | `tsc` + lint |
| `eas-update.yml` (EAS Update) | otomatis setiap merge ke `master` | OTA ke channel `preview`, hanya bila sudah ada APK dengan *native fingerprint* yang sama; bila belum, dilewati dengan peringatan |
| `eas-build.yml` (EAS Build (APK)) | manual: Actions → EAS Build (APK) → Run workflow | `eas build --local` di runner GitHub (tanpa kuota EAS), APK dilampirkan ke GitHub Release `apk-preview-<versi>` (file `jars-preview-<versi>.apk`), lalu OTA |

Alurnya:

1. Hanya kode JS/aset berubah: merge PR ke `master` → EAS Update mengirim OTA. HP live menerimanya saat
   aplikasi dibuka ulang (hanya build dengan `version` sama, `runtimeVersion.policy: appVersion`).
2. Ada perubahan native (paket native baru, plugin/izin di `app.json`, naik SDK): EAS Update melewati OTA.
   Naikkan `version` di `app.json` (12.5; `check-version-bump.sh` menolak build bila versi tidak naik), merge,
   lalu jalankan workflow EAS Build (APK). Bagikan APK dari halaman GitHub Releases.
3. `app.config.ts` tidak mengubah fingerprint live: yang di-hash adalah config hasil akhir, sama dengan
   `app.json` selama `APP_VARIANT` tidak diset.

- Jangan pernah set `APP_VARIANT` saat build/update live.

---

## 13. Git dan commit

- Repo **jars-mobile** dan **aergas** terpisah. **Jangan commit perubahan mobile bersama web** dalam satu commit/PR.
  Fitur yang menyentuh keduanya = dua commit di dua repo.
- Push/PR aergas hanya ke remote `origin` (`fnzyyy8/fshaerclone2026`).
- Jangan commit: `.env.local`, `node_modules/`, `.expo/`, `android/`, `ios/`, file kunci (`*.jks`, `*.keystore`).
- Format pesan: `feat(mobile): ...`, `fix(mobile): ...`, `chore: ...`.

---

## 14. Troubleshooting

| Gejala | Penyebab | Solusi |
|---|---|---|
| "Tidak dapat terhubung ke server" di HP | Laravel hanya listen di localhost / firewall / beda Wi-Fi | `php artisan serve --host=0.0.0.0 --port=8001`, Wi-Fi Private, izinkan `php.exe` di firewall, tes `http://<IP>:8001/api/v1/auth/me` dari browser HP |
| Emulator tidak bisa ke server | Memakai `localhost` | Emulator memakai `10.0.2.2` (otomatis bila `EXPO_PUBLIC_API_URL` kosong) |
| Port 8000 sudah dipakai | Docker/WSL memakai 8000 | Pakai 8001 + `EXPO_PUBLIC_API_PORT=8001` |
| Perubahan `.env.local` tidak berpengaruh | Env dibaca saat Metro start | Stop lalu `npx expo start` lagi (atau `npx expo start -c`) |
| Error TypeScript route tidak dikenal | Tipe route belum diperbarui | Restart Metro (membuat ulang `.expo/types/router.d.ts`) |
| Error drawer/navigation ganda | `@react-navigation/drawer` terpasang | `npm uninstall @react-navigation/drawer`; pakai `expo-router/drawer` |
| Lint: *Calling setState synchronously within an effect* | Aturan React Compiler | Lihat bagian 8.2 |
| Lint: *Cannot access refs during render* | `useRef().current` saat render | `useState(() => ...)` |
| Aplikasi di emulator tidak ikut berubah | Koneksi Fast Refresh putus | Tekan `r` di Metro, atau tutup paksa Expo Go lalu buka lagi |
| Splash/ikon/nama tidak berubah | Expo Go tidak memakai identitas app | Cek di hasil build |
| Broadcast tidak muncul | Dibuat sebelum/sesudah cek terakhir, atau mode `once` sudah ditutup | App cek tiap 60 detik; `once` hanya muncul sekali per user |
| Server hidup tapi API 401 terus | Token dicabut/kedaluwarsa (30 hari) | Login ulang |
| Build rilis gagal `ninja: error: mkdir(...)` / `Filename longer than 260 characters` | Path Windows terlalu panjang | Lihat bagian 12.4 (folder pendek + CMake 3.31.6) |
| `[CXX1300] CMake '3.31.6' was not found in SDK` | CMake versi itu belum terpasang | `android.exe sdk install cmake/3.31.6` (bagian 12.4) |
| Path `/sdcard` jadi aneh di Git Bash (adb) | Konversi path MSYS | Awali perintah dengan `MSYS_NO_PATHCONV=1` |

Perintah adb yang berguna (dari `%ANDROID_HOME%\platform-tools`):

```powershell
adb devices                                                    # daftar emulator/HP
adb shell am start -a android.intent.action.VIEW -d exp://10.0.2.2:8081   # buka app di Expo Go emulator
adb exec-out screencap -p > layar.png                          # screenshot
adb logcat -d | Select-String ReactNativeJS                    # log JavaScript
adb shell svc wifi disable                                     # simulasi offline (enable untuk menyalakan)
adb emu geo fix 106.8456 -6.2088                               # set lokasi GPS emulator (lon lat)
```

---

## 15. Checklist sebelum selesai

- [ ] `npx tsc --noEmit` bersih
- [ ] `npx expo lint` bersih
- [ ] `node --import ./scripts/test-alias.mjs --test "src/**/*.test.ts"` lulus
- [ ] Dicoba di emulator/HP: halaman tampil, tidak ada error merah
- [ ] Teks UI Bahasa Indonesia, warna dari `Brand`
- [ ] Kirim data memakai `sendOrQueue` (fitur yang mengirim data)
- [ ] Izin diminta saat dibutuhkan, dengan penjelasan
- [ ] Jika ada endpoint baru: test PHPUnit lulus + `API-MOBILE.md` diperbarui
- [ ] Commit mobile dan web terpisah; `.env.local` tidak ikut

---

## 16. Yang belum dikerjakan (roadmap)

1. **Daftar data** SK, SR, Gas In — masih placeholder di `src/app/(app)/page/[key].tsx`. Setiap daftar yang
   selesai dibuat mendapat route sendiri, seperti `src/app/(app)/customers.tsx`.
2. **Form input** modul lain di `src/app/module/[key].tsx` — masih placeholder.
3. Watermark/koordinat GPS pada foto (bila dibutuhkan oleh aturan approval).
4. `eas.json` + build APK pertama dengan server HTTPS.
5. Notifikasi push (opsional, `expo-notifications`).
6. Hapus `scripts/reset-project.js` (sisa template Expo) jika tidak dipakai.
