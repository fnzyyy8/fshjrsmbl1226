import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import { Image } from 'expo-image';
import * as Notifications from 'expo-notifications';
import { useEffect, useState } from 'react';
import { AppState, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { Brand } from '@/constants/brand';
import { isBroadcastNotification } from '@/lib/push-notifications';
import { API_BASE_URL, apiRequest, type Broadcast } from '@/services/api';
import { useAuth } from '@/stores/auth';

/**
 * Active broadcasts, same as the web popup: queued oldest first,
 * closing one records it as seen and shows the next.
 * Checked when the signed-in area opens, when the app comes back to the foreground,
 * every minute while it is open, and right away when a broadcast push notification
 * arrives or is tapped (a tap on a closed app opens it, and opening loads the list).
 */
const POLL_MS = 60_000;

export function BroadcastPopup() {
  const { token } = useAuth();
  const { height } = useWindowDimensions();
  const [state, setState] = useState<{ queue: Broadcast[]; index: number }>({ queue: [], index: 0 });
  const [imageRatio, setImageRatio] = useState<number | null>(null);

  const { queue, index } = state;
  const current = queue[index] ?? null;

  useEffect(() => {
    if (!token) return;

    async function load() {
      try {
        const res = await apiRequest<{ data: Broadcast[] }>('/broadcasts', { token });
        // Keep a queue that is still on screen; only replace a finished one.
        setState((s) => (s.index < s.queue.length ? s : { queue: res.data, index: 0 }));
      } catch {
        // Announcements are optional: try again on the next foreground.
      }
    }

    load();

    // A broadcast created while the app is open must show up without logging in again.
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') load();
    }, POLL_MS);

    const sub = AppState.addEventListener('change', (appState) => {
      if (appState === 'active') load();
    });

    const pushSubs =
      Platform.OS === 'web'
        ? []
        : [
            Notifications.addNotificationReceivedListener((notification) => {
              if (isBroadcastNotification(notification)) load();
            }),
            Notifications.addNotificationResponseReceivedListener((response) => {
              if (isBroadcastNotification(response.notification)) load();
            }),
          ];

    return () => {
      clearInterval(timer);
      sub.remove();
      pushSubs.forEach((s) => s.remove());
    };
  }, [token]);

  function close() {
    if (!current) return;
    apiRequest(`/broadcasts/${current.id}/seen`, { method: 'POST', token }).catch(() => {});
    setImageRatio(null);
    setState((s) => ({ ...s, index: s.index + 1 }));
  }

  if (!current) return null;

  const isLast = index + 1 >= queue.length;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={close}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Tutup pengumuman" />

        <View style={[styles.panel, { maxHeight: height * 0.85 }]} accessibilityViewIsModal>
          <View style={styles.header}>
            <View style={styles.headerIcon}>
              <FontAwesome6 name="bullhorn" size={13} color={Brand.green} />
            </View>
            <Text style={styles.title} numberOfLines={2}>
              {current.title || 'Pengumuman'}
            </Text>
            {queue.length > 1 && (
              <Text style={styles.counter}>
                {index + 1} / {queue.length}
              </Text>
            )}
          </View>

          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
            {current.image_path && (
              <Image
                source={{
                  uri: `${API_BASE_URL}${current.image_path}`,
                  headers: { Authorization: `Bearer ${token}`, Accept: 'image/*' },
                }}
                style={[styles.image, { aspectRatio: imageRatio ?? 4 / 3, maxHeight: height * 0.55 }]}
                contentFit="contain"
                transition={150}
                onLoad={(e) => setImageRatio(e.source.width / e.source.height)}
                accessibilityLabel="Gambar pengumuman"
              />
            )}
            {!!current.message && (
              <Text style={styles.message} selectable>
                {current.message}
              </Text>
            )}
          </ScrollView>

          <View style={styles.footer}>
            <Pressable onPress={close} accessibilityRole="button">
              {({ pressed }) => (
                  <View style={[styles.button, pressed && styles.buttonPressed]}>
                    <Text style={styles.buttonText}>{isLast ? 'Tutup' : 'Berikutnya'}</Text>
                  </View>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  panel: {
    width: '100%',
    maxWidth: 512,
    backgroundColor: Brand.white,
    borderRadius: 16,
    overflow: 'hidden',
    boxShadow: '0 25px 50px rgba(0, 0, 0, 0.25)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
    backgroundColor: '#111827',
  },
  headerIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(27, 179, 121, 0.15)',
  },
  title: { flex: 1, color: Brand.white, fontSize: 15, fontWeight: '600' },
  counter: {
    fontSize: 12,
    color: '#F3F4F6',
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  body: { flexGrow: 0 },
  bodyContent: { flexGrow: 0 },
  // A tall image is capped by maxHeight, which narrows the box through aspectRatio:
  // centre it instead of leaving it against the left edge.
  image: { width: '100%', alignSelf: 'center', backgroundColor: '#F9FAFB' },
  message: { paddingHorizontal: 18, paddingVertical: 16, fontSize: 14, lineHeight: 21, color: '#374151' },
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: Brand.slate100,
  },
  button: { backgroundColor: Brand.green, borderRadius: 8, paddingHorizontal: 20, paddingVertical: 9 },
  buttonPressed: { opacity: 0.85 },
  buttonText: { color: Brand.white, fontSize: 14, fontWeight: '600' },
});
