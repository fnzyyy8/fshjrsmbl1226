import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Brand } from '@/constants/brand';
import { useOfflineSync } from '@/lib/offline-sync';
import {
  PERMISSIONS,
  ensurePermission,
  formatBytes,
  getAllPermissions,
  getCurrentPosition,
  getStorageInfo,
  takePhoto,
  type GeoPoint,
  type StorageInfo,
  type PermissionKey,
  type PermissionStatus,
} from '@/lib/permissions';

type Statuses = Record<PermissionKey, PermissionStatus>;

/** Device setup: permissions, a quick camera/GPS check, and the offline outbox. */
export default function DeviceScreen() {
  const [statuses, setStatuses] = useState<Statuses | null>(null);
  const [testPhoto, setTestPhoto] = useState<string | null>(null);
  const [position, setPosition] = useState<GeoPoint | null>(null);
  const [locating, setLocating] = useState(false);
  const [storage, setStorage] = useState<StorageInfo | null>(null);

  const refresh = useCallback(() => {
    getAllPermissions()
      .then((s) => {
        setStatuses(s);
        setStorage(getStorageInfo());
      })
      .catch(() => {});
  }, []);

  // Re-check on focus and when coming back from the system settings.
  useFocusEffect(refresh);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);

  async function allow(key: PermissionKey) {
    await ensurePermission(key);
    refresh();
  }

  async function testCamera() {
    const photo = await takePhoto();
    refresh();
    if (photo) setTestPhoto(photo.uri);
  }

  async function testLocation() {
    setLocating(true);
    try {
      const pos = await getCurrentPosition();
      refresh();
      if (pos) setPosition(pos);
      else Alert.alert('Lokasi belum didapat', 'Pastikan GPS aktif dan izin lokasi diberikan.');
    } finally {
      setLocating(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.section}>Izin Aplikasi</Text>
      <View style={styles.card}>
        {(Object.keys(PERMISSIONS) as PermissionKey[]).map((key, i, all) => (
          <PermissionRow
            key={key}
            permKey={key}
            status={statuses?.[key] ?? null}
            onAllow={() => allow(key)}
            last={i === all.length - 1}
          />
        ))}
        {storage && (
          <View style={styles.space}>
            <View style={styles.spaceHead}>
              <Text style={styles.spaceLabel}>Memori HP tersisa</Text>
              <Text style={[styles.spaceValue, storage.low && { color: Brand.danger }]}>
                {formatBytes(storage.freeBytes)} dari {formatBytes(storage.totalBytes)}
              </Text>
            </View>
            <View style={styles.spaceTrack}>
              <View
                style={[
                  styles.spaceFill,
                  {
                    width: `${Math.min(100, Math.round((1 - storage.freeBytes / storage.totalBytes) * 100))}%`,
                    backgroundColor: storage.low ? Brand.danger : Brand.navy,
                  },
                ]}
              />
            </View>
            {storage.low && (
              <Text style={[styles.hint, { color: Brand.danger }]}>
                Memori hampir penuh. Kosongkan memori agar foto dan data offline bisa tersimpan.
              </Text>
            )}
          </View>
        )}
      </View>

      <Text style={styles.section}>Cek Perangkat</Text>
      <View style={styles.card}>
        <View style={styles.buttons}>
          <ActionButton icon="camera" label="Tes Kamera" onPress={testCamera} />
          <ActionButton icon="location-crosshairs" label="Cek Lokasi GPS" onPress={testLocation} busy={locating} />
        </View>
        {testPhoto && <Image source={{ uri: testPhoto }} style={styles.preview} contentFit="cover" />}
        {position && (
          <View style={styles.geo}>
            <FontAwesome6 name="location-dot" size={14} color={Brand.green} />
            <Text style={styles.geoText} selectable>
              {position.latitude.toFixed(6)}, {position.longitude.toFixed(6)}
              {position.accuracy !== null ? `  (±${Math.round(position.accuracy)} m)` : ''}
            </Text>
          </View>
        )}
      </View>

      <OfflineSection />
    </ScrollView>
  );
}

function PermissionRow({
  permKey,
  status,
  onAllow,
  last,
}: {
  permKey: PermissionKey;
  status: PermissionStatus | null;
  onAllow: () => void;
  last: boolean;
}) {
  const info = PERMISSIONS[permKey];
  const granted = status?.granted ?? false;
  const blocked = status !== null && !granted && !status.canAskAgain;

  return (
    <View style={[styles.row, !last && styles.rowBorder]}>
      <View style={styles.rowIcon}>
        <FontAwesome6 name={info.icon} size={16} color={Brand.navy} />
      </View>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>
          {info.title}
          {!info.required && <Text style={styles.optional}>  opsional</Text>}
        </Text>
        <Text style={styles.rowDesc}>{info.description}</Text>
      </View>
      {status === null ? (
        <ActivityIndicator size="small" color={Brand.slate400} />
      ) : status.unavailable ? (
        <View style={[styles.chip, styles.chipMuted]}>
          <Text style={[styles.chipText, { color: Brand.slate500 }]}>Aktif di APK</Text>
        </View>
      ) : granted ? (
        <View style={[styles.chip, styles.chipOk]}>
          <FontAwesome6 name="check" size={11} color={Brand.greenDark} />
          <Text style={[styles.chipText, { color: Brand.greenDark }]}>Diizinkan</Text>
        </View>
      ) : (
          <Pressable onPress={blocked ? () => Linking.openSettings() : onAllow} accessibilityRole="button">
            {({ pressed }) => (
                <View style={[styles.allow, pressed && styles.pressed]}>
                  <Text style={styles.allowText}>{blocked ? 'Pengaturan' : 'Izinkan'}</Text>
                </View>
            )}
          </Pressable>
      )}
    </View>
  );
}

function OfflineSection() {
  const { isOnline, syncing, items, pendingCount, syncNow, retry, remove } = useOfflineSync();

  function confirmRemove(id: string, label: string) {
    Alert.alert('Hapus data offline?', `"${label}" belum terkirim dan akan dihapus dari HP ini.`, [
      { text: 'Batal', style: 'cancel' },
      { text: 'Hapus', style: 'destructive', onPress: () => remove(id) },
    ]);
  }

  return (
    <>
      <Text style={styles.section}>Data Offline</Text>
      <View style={styles.card}>
        <View style={styles.statusLine}>
          <View style={[styles.dot, { backgroundColor: isOnline === false ? Brand.danger : Brand.green }]} />
          <Text style={styles.statusText}>
            {isOnline === null ? 'Memeriksa koneksi...' : isOnline ? 'Online' : 'Offline'}
            {' · '}
            {pendingCount > 0 ? `${pendingCount} data menunggu dikirim` : 'semua data sudah terkirim'}
          </Text>
        </View>

        {items.map((item) => (
          <View key={item.id} style={styles.item}>
            <View style={styles.rowText}>
              <Text style={styles.itemLabel}>{item.label}</Text>
              <Text style={styles.itemMeta}>
                {new Date(item.createdAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
                {item.files.length > 0 ? ` · ${item.files.length} foto` : ''}
              </Text>
              {item.lastError && (
                <Text style={[styles.itemMeta, item.status === 'failed' && { color: Brand.danger }]}>
                  {item.lastError}
                </Text>
              )}
            </View>
            {item.status === 'failed' && (
              <Pressable onPress={() => retry(item.id)} hitSlop={8} style={styles.iconBtn} accessibilityLabel="Coba kirim lagi">
                <FontAwesome6 name="rotate-right" size={15} color={Brand.navy} />
              </Pressable>
            )}
            <Pressable
              onPress={() => confirmRemove(item.id, item.label)}
              hitSlop={8}
              style={styles.iconBtn}
              accessibilityLabel="Hapus data offline">
              <FontAwesome6 name="trash-can" size={15} color={Brand.danger} />
            </Pressable>
          </View>
        ))}

        {pendingCount > 0 && (
          <ActionButton icon="cloud-arrow-up" label="Kirim Sekarang" onPress={syncNow} busy={syncing} />
        )}
        <Text style={styles.hint}>
          Saat tidak ada sinyal, form dan foto disimpan di HP dan dikirim otomatis begitu koneksi kembali. Jangan
          logout sebelum semua data terkirim.
        </Text>
      </View>
    </>
  );
}

function ActionButton({
  icon,
  label,
  onPress,
  busy,
}: {
  icon: keyof typeof FontAwesome6.glyphMap;
  label: string;
  onPress: () => void;
  busy?: boolean;
}) {
  return (
      <Pressable onPress={onPress} disabled={busy} accessibilityRole="button" style={styles.actionSlot}>
        {({ pressed }) => (
            <View style={[styles.action, pressed && styles.pressed]}>
              {busy ? <ActivityIndicator size="small" color={Brand.navy} /> : <FontAwesome6 name={icon} size={14} color={Brand.navy} />}
              <Text style={styles.actionText}>{label}</Text>
            </View>
        )}
      </Pressable>
  );
}

const styles = StyleSheet.create({
  actionSlot: { flex: 1 },
  content: { padding: 16, paddingBottom: 96, gap: 8, width: '100%', maxWidth: 640, alignSelf: 'center' },
  section: { fontSize: 12, fontWeight: '700', color: Brand.slate500, textTransform: 'uppercase', marginTop: 8, marginLeft: 4 },
  card: {
    backgroundColor: Brand.white,
    borderWidth: 1,
    borderColor: Brand.slate200,
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 12 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: Brand.slate100 },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(4, 155, 213, 0.10)',
  },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 14, fontWeight: '600', color: Brand.slate900 },
  optional: { fontSize: 11, fontWeight: '400', color: Brand.slate400 },
  rowDesc: { fontSize: 12, color: Brand.slate500, marginTop: 2, lineHeight: 17 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  chipOk: { backgroundColor: 'rgba(27, 179, 121, 0.12)' },
  chipMuted: { backgroundColor: Brand.slate100 },
  chipText: { fontSize: 12, fontWeight: '600' },
  allow: { backgroundColor: Brand.navy, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7 },
  allowText: { color: Brand.white, fontSize: 12, fontWeight: '600' },
  pressed: { opacity: 0.85 },
  hint: { fontSize: 12, color: Brand.slate500, lineHeight: 17 },
  space: { gap: 6 },
  spaceHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  spaceLabel: { fontSize: 13, fontWeight: '600', color: Brand.slate700 },
  spaceValue: { fontSize: 12, color: Brand.slate500 },
  spaceTrack: { height: 8, borderRadius: 4, backgroundColor: Brand.slate100, overflow: 'hidden' },
  spaceFill: { height: 8, borderRadius: 4 },
  buttons: { flexDirection: 'row', gap: 10 },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: Brand.navy,
    borderRadius: 10,
    paddingVertical: 11,
  },
  actionText: { color: Brand.navy, fontSize: 13, fontWeight: '600' },
  preview: { width: '100%', aspectRatio: 4 / 3, borderRadius: 10, backgroundColor: Brand.slate100 },
  geo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  geoText: { fontSize: 13, color: Brand.slate700 },
  statusLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  statusText: { fontSize: 13, color: Brand.slate700, flex: 1 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: Brand.slate200,
    borderRadius: 10,
    padding: 12,
  },
  itemLabel: { fontSize: 13, fontWeight: '600', color: Brand.slate900 },
  itemMeta: { fontSize: 12, color: Brand.slate500, marginTop: 2 },
  iconBtn: { padding: 8 },
});
