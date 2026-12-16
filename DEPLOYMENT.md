# Deployment — JarsByJargas (live) dan JARS Dev (development)

Dua aplikasi dari satu kode, terpasang berdampingan di HP tanpa saling menimpa.

| | Live | Development |
|---|---|---|
| Nama di HP | JarsByJargas | JARS Dev |
| Paket Android | `com.jargas.jarsbyjargas` | `com.jargas.jarsbyjargas.dev` |
| Scheme | `jarsmobile` | `jarsmobile-dev` |
| Profil `eas.json` | `preview` (channel `preview`) | `development` (channel `development`) |
| Dibuat di | GitHub Actions | Server EAS, dijalankan dari laptop |
| Kode JS dari | APK + update OTA | Metro di laptop |
| Server API | Produksi (HTTPS, env EAS `preview`) | Laravel di laptop (IP laptop, port 8000) |
| Push notification | Aktif (`google-services.json`) | Aktif (`google-services.dev.json`, client `.dev` terdaftar di Firebase) |

Pembedanya `app.config.ts`: tanpa `APP_VARIANT` config sama persis dengan `app.json` (live);
`APP_VARIANT=development` mengganti nama, paket, dan scheme. Data, antrean offline, login, keystore, dan nomor
versi terpisah per paket.

> Build/update live **tidak pernah** memakai `APP_VARIANT`. Perintah development **selalu** memakainya.

---

## 1. Aplikasi live

Build dan update hanya lewat GitHub Actions (`.github/workflows/`), bukan dari laptop.

| Workflow | Kapan jalan | Yang dilakukan |
|---|---|---|
| `ci.yml` | Setiap PR | `tsc --noEmit` + `expo lint src` |
| `eas-update.yml` (EAS Update) | Otomatis setiap merge ke `master` | OTA ke channel `preview`, hanya bila sudah ada APK dengan native fingerprint yang sama |
| `eas-build.yml` (EAS Build (APK)) | Manual | `eas build --local` di runner (tanpa kuota EAS) → GitHub Release `apk-preview-<versi>` → OTA |

### 1.1 Perubahan JS saja (tanpa build)

Contoh: halaman, komponen, logika di `src/`, teks, gambar.

1. Cek lokal: `npx tsc --noEmit` dan `npx expo lint src`.
2. Buat PR ke `master`, tunggu `ci.yml` hijau.
3. Merge PR.
4. **EAS Update** jalan otomatis → OTA terkirim ke channel `preview`.
5. HP menerima update saat aplikasi ditutup lalu dibuka ulang.

OTA hanya sampai ke APK dengan `version` sama (`runtimeVersion.policy: appVersion`).

### 1.2 Perubahan native (wajib build APK)

Contoh: paket baru yang punya kode native (`npx expo install ...`), plugin atau izin baru di `app.json`,
naik versi SDK Expo.

1. Naikkan `version` di `app.json` (mis. `1.4.1` → `1.4.2`). Tanpa ini `check-version-bump.sh` menolak build.
2. Buat PR, tunggu `ci.yml` hijau, merge ke `master`.
   EAS Update akan melewati OTA dengan peringatan **"Native code changed"**: normal.
3. GitHub → **Actions** → **EAS Build (APK)** → **Run workflow**, isi catatan perubahan, jalankan.
4. Tunggu ±40 menit. Workflow: tsc + lint → cek fingerprint dan versi → build APK → GitHub Release
   `apk-preview-<versi>` (prerelease, mis. `apk-preview-1.4.2`, file `jars-preview-1.4.2.apk`) → OTA.
   Versi yang sama dibuild ulang (native sama) diberi nomor run: `apk-preview-1.4.2-8`.
5. Unduh APK dari **Releases**, pasang di HP lapangan. APK menimpa versi lama tanpa menghapus data.

**Tanda harus 1.2:** setelah merge, ringkasan workflow EAS Update berisi "Native code changed".

### 1.3 Syarat sekali pasang (sudah ada)

- Secret repo `EXPO_TOKEN` (Settings → Secrets and variables → Actions).
- Variabel repo `EXPO_PUBLIC_API_URL` (Settings → Secrets and variables → Actions → Variables): alamat
  server HTTPS, mis. `https://jars.jargas-pgas.my.id`. Kedua workflow (APK dan OTA) memakainya dan berhenti
  bila kosong atau bukan HTTPS (`.github/scripts/check-api-url.sh`). Ganti server = ubah variabel ini, lalu
  jalankan **EAS Update** (atau **EAS Build (APK)** bila kode native berubah).
- Variabel env EAS `preview`: `SENTRY_AUTH_TOKEN` (sensitif). **Jangan** isi `EXPO_PUBLIC_API_URL` di sana,
  supaya alamat server hanya diatur dari GitHub. Cek: `npx eas-cli@latest env:list --environment preview`.

---

## 2. Aplikasi development

### 2.1 Build (sekali; ulang hanya bila ada perubahan native)

1. Cek login: `npx eas-cli@latest whoami`.
2. Pastikan env `development` **tidak** berisi `EXPO_PUBLIC_API_URL` (kalau ada, JARS Dev memakai server produksi):
   ```powershell
   npx eas-cli@latest env:list --environment development
   ```
   Daftar itu harus berisi `GOOGLE_SERVICES_DEV_JSON` (tipe file, secret). `google-services.dev.json` tidak ada di
   git karena repo publik; build EAS mengambilnya dari variabel ini, Metro lokal dari file di root proyek. Setelah
   key Firebase diganti, unduh ulang file itu dari Firebase Console lalu perbarui variabelnya:
   ```powershell
   npx eas-cli@latest env:update --variable-environment development --variable-name GOOGLE_SERVICES_DEV_JSON --type file --value ./google-services.dev.json
   ```
3. Build (butuh internet, memakai kuota build EAS):
   ```powershell
   npx eas-cli@latest build --profile development --platform android
   ```
   Build pertama bertanya "Generate a new Android Keystore?" → **Yes** (keystore sendiri untuk paket `.dev`).
4. Buka link/QR hasil build di HP, unduh dan pasang APK (izinkan "instal aplikasi tidak dikenal").

### 2.2 Pakai sehari-hari (tanpa build)

1. Nyalakan aergas di laptop (container `jars-app`, port 8000).
2. HP dan laptop di Wi-Fi yang sama. Tes dari browser HP: `http://<IP laptop>:8000`
   (IP dari `ipconfig`; bila gagal, izinkan port 8000 di Windows Firewall).
3. Jalankan Metro:
   ```powershell
   $env:APP_VARIANT='development'; npx expo start
   ```
4. Buka JARS Dev → pilih server Metro atau scan QR.
5. Login dengan akun di database **lokal**.
6. Simpan file → perubahan langsung muncul di HP.

Setelah APK terpasang, langkah 2.2 cukup jaringan lokal (tanpa internet): `$env:EXPO_OFFLINE=1` sebelum
`npx expo start`. Catatan: status online aplikasi masih dihitung dari koneksi internet, jadi tanpa internet
data masuk antrean offline.

---

## 3. Checklist rilis live

- [ ] `npx tsc --noEmit` dan `npx expo lint src` bersih
- [ ] Ada perubahan native? → `version` di `app.json` dinaikkan
- [ ] PR → `ci.yml` hijau → merge ke `master`
- [ ] Lihat ringkasan **EAS Update**: OTA terkirim, atau "Native code changed" → jalankan **EAS Build (APK)**
- [ ] APK baru (bila ada) diunduh dari Releases dan diuji di HP: login, foto, GPS, offline → online, BA
