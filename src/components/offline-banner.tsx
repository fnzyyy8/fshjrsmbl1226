import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Brand } from '@/constants/brand';
import { useOfflineSync } from '@/lib/offline-sync';

/** Small pop-up at the bottom left: offline, data waiting, or data that failed. Tap for details. */
export function OfflineBanner() {
  const { isOnline, syncing, pendingCount, failedCount } = useOfflineSync();
  const insets = useSafeAreaInsets();

  let tone: 'offline' | 'pending' | 'failed';
  let text: string;
  if (failedCount > 0) {
    tone = 'failed';
    text = `${failedCount} gagal dikirim`;
  } else if (isOnline === false) {
    tone = 'offline';
    text = pendingCount > 0 ? `Offline · ${pendingCount} tersimpan` : 'Tidak ada jaringan';
  } else if (pendingCount > 0) {
    tone = 'pending';
    text = syncing ? `Mengirim ${pendingCount} data...` : `${pendingCount} menunggu`;
  } else {
    return null;
  }

  const colors = TONES[tone];

  return (
      <Pressable
          // Failed data: straight to the page where it is fixed; otherwise the outbox on "Izin Aplikasi".
          onPress={() => router.navigate(tone === 'failed' ? '/sync-failed' : '/device')}
          accessibilityRole="button"
          accessibilityLabel={text}
          style={({ pressed }) => [
            styles.popup,
            { backgroundColor: colors.bg, bottom: Math.max(insets.bottom, 8) + 8 },
            pressed && styles.pressed,
          ]}>
        {syncing && tone === 'pending' ? (
            <ActivityIndicator size="small" color={Brand.white} />
        ) : tone === 'offline' ? (
            <NoNetworkIcon />
        ) : (
            <FontAwesome6 name={colors.icon} size={13} color={Brand.white} />
        )}
        <Text style={styles.text} numberOfLines={1}>
          {text}
        </Text>
      </Pressable>
  );
}

/** FontAwesome (free) has no "wifi-slash", so draw a slash over the wifi icon. */
function NoNetworkIcon() {
  return (
      <View style={styles.icon}>
        <FontAwesome6 name="wifi" size={13} color={Brand.white} />
        <View style={styles.slash} />
      </View>
  );
}

const TONES = {
  offline: { bg: '#334155', icon: 'wifi' },
  pending: { bg: Brand.navyDark, icon: 'cloud-arrow-up' },
  failed: { bg: Brand.danger, icon: 'triangle-exclamation' },
} as const;

const styles = StyleSheet.create({
  popup: {
    position: 'absolute',
    left: 12,
    maxWidth: 220,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    boxShadow: '0 4px 12px rgba(15, 23, 42, 0.25)',
  },
  pressed: { opacity: 0.85 },
  text: { flexShrink: 1, color: Brand.white, fontSize: 12, fontWeight: '600' },
  icon: { width: 16, height: 16, alignItems: 'center', justifyContent: 'center' },
  slash: {
    position: 'absolute',
    width: 20,
    height: 2,
    borderRadius: 1,
    backgroundColor: Brand.white,
    transform: [{ rotate: '45deg' }],
  },
});