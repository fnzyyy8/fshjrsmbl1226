import { Camera } from 'expo-camera';
import { Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import * as MediaLibrary from 'expo-media-library';
import { Alert, Linking, PermissionsAndroid, Platform, type Permission } from 'react-native';

/**
 * Device permissions the app uses for field work.
 * "storage" is the phone's shared storage (photos in the gallery / DCIM): reading
 * documentation photos and saving copies there. The offline outbox itself lives in
 * the app's private folder, which Android never asks permission for.
 */
export type PermissionKey = 'camera' | 'location' | 'storage';

export type PermissionStatus = {
  granted: boolean;
  /** false = the user chose "don't ask again": only the system settings can change it. */
  canAskAgain: boolean;
  /** Cannot be checked here (e.g. a module Expo Go does not allow); works in the installed app. */
  unavailable?: boolean;
};

export const PERMISSIONS: Record<
  PermissionKey,
  { title: string; description: string; icon: 'camera' | 'location-dot' | 'hard-drive'; required: boolean }
> = {
  camera: {
    title: 'Kamera',
    description: 'Mengambil foto dokumentasi SK, SR, dan Gas In.',
    icon: 'camera',
    required: true,
  },
  location: {
    title: 'Lokasi (GPS)',
    description: 'Mencatat titik lokasi saat foto diambil sebagai bukti pemasangan.',
    icon: 'location-dot',
    required: true,
  },
  storage: {
    title: 'Penyimpanan',
    description: 'Membaca dan menyimpan foto dokumentasi di memori HP (galeri).',
    icon: 'hard-drive',
    required: true,
  },
};

type Response = { granted: boolean; canAskAgain: boolean };

const toStatus = (r: Response): PermissionStatus => ({ granted: r.granted, canAskAgain: r.canAskAgain });

const handlers: Record<PermissionKey, { get: () => Promise<Response>; request: () => Promise<Response> }> = {
  camera: {
    get: () => Camera.getCameraPermissionsAsync(),
    request: () => Camera.requestCameraPermissionsAsync(),
  },
  location: {
    get: () => Location.getForegroundPermissionsAsync(),
    request: () => Location.requestForegroundPermissionsAsync(),
  },
  storage: Platform.OS === 'android'
    ? { get: getAndroidStorage, request: requestAndroidStorage }
    : {
        // iOS: the photo library. Only photos: the app never needs audio or video.
        get: () => MediaLibrary.getPermissionsAsync(false, ['photo']),
        request: () => MediaLibrary.requestPermissionsAsync(false, ['photo']),
      },
};

/**
 * Android storage permission differs by version:
 * - Android 7–9  (API 24–28): READ + WRITE_EXTERNAL_STORAGE
 * - Android 10–12 (API 29–32): READ_EXTERNAL_STORAGE (writing to the gallery needs none)
 * - Android 13+  (API 33+):   READ_MEDIA_IMAGES ("Foto dan video"), on 14+ also the
 *   "selected photos only" option (READ_MEDIA_VISUAL_USER_SELECTED), which also counts.
 */
function androidStoragePermissions(): Permission[] {
  const api = Number(Platform.Version);
  const P = PermissionsAndroid.PERMISSIONS;
  if (api >= 34) return [P.READ_MEDIA_IMAGES, P.READ_MEDIA_VISUAL_USER_SELECTED];
  if (api >= 33) return [P.READ_MEDIA_IMAGES];
  if (api >= 29) return [P.READ_EXTERNAL_STORAGE];
  return [P.READ_EXTERNAL_STORAGE, P.WRITE_EXTERNAL_STORAGE];
}

/**
 * expo-media-library's own reading (it knows the version rules and "selected photos" access),
 * also counted: the raw checks below alone could miss an access the system shows as allowed.
 */
async function mediaLibraryGranted(): Promise<boolean> {
  try {
    return (await MediaLibrary.getPermissionsAsync(false, ['photo'])).granted;
  } catch {
    return false;
  }
}

async function getAndroidStorage(): Promise<Response> {
  const perms = androidStoragePermissions();
  const checks = await Promise.all(perms.map((p) => PermissionsAndroid.check(p)));
  // On 14+ either full or "selected photos" access is enough.
  const granted =
    (Number(Platform.Version) >= 34 ? checks.some(Boolean) : checks.every(Boolean)) || (await mediaLibraryGranted());
  // Android cannot tell "never ask again" without asking; requestAndroidStorage finds out.
  return { granted, canAskAgain: true };
}

async function requestAndroidStorage(): Promise<Response> {
  const perms = androidStoragePermissions();
  const results = Object.values(await PermissionsAndroid.requestMultiple(perms));
  const G = PermissionsAndroid.RESULTS;
  const granted =
    (Number(Platform.Version) >= 34 ? results.includes(G.GRANTED) : results.every((r) => r === G.GRANTED)) ||
    (await mediaLibraryGranted());
  return { granted, canAskAgain: granted || !results.includes(G.NEVER_ASK_AGAIN) };
}

// ---------- Storage space ----------

export type StorageInfo = { freeBytes: number; totalBytes: number; low: boolean };

/** Below this the offline outbox may not fit a day of photos. */
const LOW_SPACE_BYTES = 500 * 1024 * 1024;

export function getStorageInfo(): StorageInfo | null {
  if (Platform.OS === 'web') return null;
  try {
    const freeBytes = Paths.availableDiskSpace;
    return { freeBytes, totalBytes: Paths.totalDiskSpace, low: freeBytes < LOW_SPACE_BYTES };
  } catch {
    return null;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${Math.round(bytes / 1024 ** 2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export async function getPermission(key: PermissionKey): Promise<PermissionStatus> {
  if (Platform.OS === 'web') return { granted: true, canAskAgain: true };
  return toStatus(await handlers[key].get());
}

/** Every permission's status; one that cannot be read counts as not granted. */
export async function getAllPermissions(): Promise<Record<PermissionKey, PermissionStatus>> {
  const keys = Object.keys(PERMISSIONS) as PermissionKey[];
  const values = await Promise.allSettled(keys.map(getPermission));
  return Object.fromEntries(
    keys.map((k, i) => {
      const v = values[i];
      return [k, v.status === 'fulfilled' ? v.value : { granted: false, canAskAgain: false, unavailable: true }];
    }),
  ) as Record<PermissionKey, PermissionStatus>;
}

/**
 * Ask for a permission. When it was blocked for good, offers to open the system settings.
 * Returns true when the permission is granted.
 */
export async function ensurePermission(key: PermissionKey): Promise<boolean> {
  if (Platform.OS === 'web') return true;

  const current = await handlers[key].get();
  if (current.granted) return true;

  if (current.canAskAgain) {
    const asked = await handlers[key].request();
    if (asked.granted) return true;
    if (asked.canAskAgain) return false;
  }

  Alert.alert(
    `Izin ${PERMISSIONS[key].title} ditolak`,
    `${PERMISSIONS[key].description}\n\nAktifkan izin ini di Pengaturan aplikasi.`,
    [
      { text: 'Nanti', style: 'cancel' },
      { text: 'Buka Pengaturan', onPress: () => Linking.openSettings() },
    ],
  );
  return false;
}

// ---------- Helpers built on the permissions ----------

export type GeoPoint = {
  latitude: number;
  longitude: number;
  /** Metres; null when the device does not report it. */
  accuracy: number | null;
  /** ISO time the fix was taken. */
  takenAt: string;
};

/** Current GPS position, or null when location is denied or turned off. */
export async function getCurrentPosition(): Promise<GeoPoint | null> {
  if (!(await ensurePermission('location'))) return null;

  if (!(await Location.hasServicesEnabledAsync())) {
    Alert.alert('GPS tidak aktif', 'Nyalakan Lokasi/GPS di HP Anda lalu coba lagi.');
    return null;
  }

  try {
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    return {
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
      accuracy: pos.coords.accuracy ?? null,
      takenAt: new Date(pos.timestamp).toISOString(),
    };
  } catch {
    // No fix right now (indoors, weak signal): fall back to the last known one.
    const last = await Location.getLastKnownPositionAsync();
    return last
      ? {
          latitude: last.coords.latitude,
          longitude: last.coords.longitude,
          accuracy: last.coords.accuracy ?? null,
          takenAt: new Date(last.timestamp).toISOString(),
        }
      : null;
  }
}

export type PickedPhoto = { uri: string; width: number; height: number; mimeType: string; fileName: string };

const PHOTO_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  quality: 0.8,
  exif: true,
};

function toPhoto(result: ImagePicker.ImagePickerResult): PickedPhoto | null {
  if (result.canceled || !result.assets[0]) return null;
  const a = result.assets[0];
  return {
    uri: a.uri,
    width: a.width,
    height: a.height,
    mimeType: a.mimeType ?? 'image/jpeg',
    fileName: a.fileName ?? `foto-${Date.now()}.jpg`,
  };
}

/** Take a photo with the camera. Null when cancelled or the permission is denied. */
export async function takePhoto(): Promise<PickedPhoto | null> {
  if (!(await ensurePermission('camera'))) return null;
  return toPhoto(await ImagePicker.launchCameraAsync(PHOTO_OPTIONS));
}

/** Pick a photo from the gallery (the Android photo picker needs no permission). */
export async function pickPhoto(): Promise<PickedPhoto | null> {
  return toPhoto(await ImagePicker.launchImageLibraryAsync(PHOTO_OPTIONS));
}
