import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import { Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Brand } from '@/constants/brand';
import { useAuth } from '@/stores/auth';

/**
 * Landing screen for a module from the menu. The forms themselves come next;
 * for now this confirms access and says which modules are web-only.
 */
export default function ModuleScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const { user } = useAuth();
  const module = user?.modules.find((m) => m.key === key);

  if (!module) {
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ title: 'Modul' }} />
        <Text style={styles.text}>Modul tidak ditemukan atau Anda tidak punya akses.</Text>
      </View>
    );
  }

  return (
    <View style={styles.center}>
      <Stack.Screen options={{ title: module.title }} />
      <View style={styles.iconBox}>
        <FontAwesome6 name={module.icon as keyof typeof FontAwesome6.glyphMap} size={26} color={Brand.navy} />
      </View>
      <Text style={styles.title}>{module.action}</Text>
      <Text style={styles.text}>
        {module.mobile
          ? 'Form untuk modul ini sedang disiapkan di aplikasi mobile.'
          : 'Modul ini saat ini hanya tersedia di versi web JARS.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
  iconBox: {
    width: 64,
    height: 64,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(4, 155, 213, 0.10)',
    marginBottom: 6,
  },
  title: { fontSize: 18, fontWeight: '700', color: Brand.slate900, textAlign: 'center' },
  text: { fontSize: 14, lineHeight: 20, color: Brand.slate600, textAlign: 'center', maxWidth: 360 },
});
