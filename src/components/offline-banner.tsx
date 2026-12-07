import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Brand } from '@/constants/brand';
import { useOfflineSync } from '@/lib/offline-sync';

/** Small bar at the bottom: offline, data waiting to be sent, or data that failed. Tap for details. */
export function OfflineBanner() {
  const { isOnline, syncing, pendingCount, failedCount } = useOfflineSync();
  const insets = useSafeAreaInsets();

  let tone: 'offline' | 'pending' | 'failed';
  let text: string;
  if (failedCount > 0) {
    tone = 'failed';
    text = `${failedCount} data gagal dikirim. Ketuk untuk melihat.`;
  } else if (isOnline === false) {
    tone = 'offline';
    text =
      pendingCount > 0
        ? `Offline · ${pendingCount} data tersimpan di HP, dikirim otomatis saat online.`
        : 'Offline · data baru akan disimpan di HP dulu.';
  } else if (pendingCount > 0) {
    tone = 'pending';
    text = syncing ? `Mengirim ${pendingCount} data...` : `${pendingCount} data menunggu dikirim.`;
  } else {
    return null;
  }

  const colors = TONES[tone];

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, 8) + 8 }]}>
      <Pressable onPress={() => router.navigate('/device')} accessibilityRole="button" style={styles.barSlot}>
        {({ pressed }) => (
            <View style={[styles.bar, { backgroundColor: colors.bg }, pressed && styles.pressed]}>
              {syncing && tone === 'pending' ? (
                  <ActivityIndicator size="small" color={Brand.white} />
              ) : (
                  <FontAwesome6 name={colors.icon} size={14} color={Brand.white} />
              )}
              <Text style={styles.text} numberOfLines={2}>
                {text}
              </Text>
              <FontAwesome6 name="chevron-right" size={12} color="rgba(255,255,255,0.8)" />
            </View>
        )}
      </Pressable>
    </View>
  );
}

const TONES = {
  offline: { bg: '#334155', icon: 'wifi' },
  pending: { bg: Brand.navyDark, icon: 'cloud-arrow-up' },
  failed: { bg: Brand.danger, icon: 'triangle-exclamation' },
} as const;

const styles = StyleSheet.create({
  barSlot: { width: '100%', maxWidth: 520 },
  wrap: { position: 'absolute', left: 12, right: 12, alignItems: 'center' },
  bar: {
    width: '100%',
    maxWidth: 520,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
    boxShadow: '0 8px 20px rgba(15, 23, 42, 0.25)',
  },
  pressed: { opacity: 0.9 },
  text: { flex: 1, color: Brand.white, fontSize: 13, fontWeight: '500' },
});
