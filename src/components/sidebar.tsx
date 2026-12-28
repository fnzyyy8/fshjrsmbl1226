import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, usePathname, useGlobalSearchParams, type Href } from 'expo-router';
import { DrawerContentScrollView, type DrawerContentComponentProps } from 'expo-router/drawer';
import * as WebBrowser from 'expo-web-browser';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Brand } from '@/constants/brand';
import { API_BASE_URL } from '@/services/api';
import { useAuth } from '@/stores/auth';
import { useTasks } from '@/domains/tasks/queries';
import { useOfflineSync } from '@/lib/offline-sync';
import { buildSidebar, roleLabel, sidebarFooter, type SidebarItem } from '@/lib/sidebar';

type IconName = keyof typeof FontAwesome6.glyphMap;

/** Path of an item, to compare with the current screen. */
function itemPath(href: Href | undefined): string | null {
  if (!href) return null;
  if (typeof href === 'string') return href;
  const params = (href.params ?? {}) as Record<string, string>;
  return href.pathname.replace(/\[(\w+)\]/g, (_, k) => params[k] ?? '');
}

export function Sidebar(props: DrawerContentComponentProps) {
  const { user, signOut } = useAuth();
  const offline = useOfflineSync();
  const pathname = usePathname();
  const params = useGlobalSearchParams<{ key?: string }>();
  const insets = useSafeAreaInsets();
  // Red dot on "Tugas Anda" while documents wait for the user's signature (as on the web).
  const { data: tasks } = useTasks();
  const pendingTasks = tasks?.pending_count ?? 0;

  if (!user) return null;

  const sections = buildSidebar(user);
  const currentPath = pathname.startsWith('/page') && params.key ? `/page/${params.key}` : pathname;

  async function open(item: SidebarItem) {
    props.navigation.closeDrawer();
    if (item.href) {
      router.navigate(item.href);
      return;
    }
    if (item.webPath) {
      await WebBrowser.openBrowserAsync(`${API_BASE_URL}${item.webPath}`, {
        toolbarColor: Brand.navy,
        controlsColor: Brand.white,
      });
    }
  }

  function confirmSignOut() {
    // Unsent offline data belongs to this account and is only sent while it is signed in.
    const unsent = offline.items.length + offline.unsentDrafts;
    const message =
      unsent > 0
        ? `Masih ada ${unsent} draft atau data offline yang belum terkirim. Semuanya tetap di HP ini dan baru bisa dikirim setelah Anda login lagi dengan akun ini.\n\nTetap keluar?`
        : 'Keluar dari akun ini?';

    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(message)) signOut();
      return;
    }
    Alert.alert('Logout', message, [
      { text: 'Batal', style: 'cancel' },
      { text: 'Keluar', style: 'destructive', onPress: () => signOut() },
    ]);
  }

  return (
    <View style={styles.root}>
      {/* Logo */}
      <View style={[styles.logoBar, { paddingTop: insets.top }]}>
        <Image
          source={require('@/assets/images/jarvis-sidebar.png')}
          style={styles.logo}
          contentFit="contain"
          accessibilityLabel="Logo JARVIS"
        />
        <Pressable
          onPress={() => props.navigation.closeDrawer()}
          hitSlop={10}
          style={styles.close}
          accessibilityRole="button"
          accessibilityLabel="Tutup menu">
          <FontAwesome6 name="xmark" size={18} color={Brand.slate600} />
        </Pressable>
      </View>

      {/* User info */}
      <View style={styles.userBox}>
        <LinearGradient
          colors={[Brand.navy, Brand.green]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.avatar}>
          <Text style={styles.avatarText}>{user.name.charAt(0).toUpperCase()}</Text>
        </LinearGradient>
        <View style={styles.userText}>
          <Text style={styles.userName} numberOfLines={1}>
            {user.name}
          </Text>
          <View style={styles.roles}>
            {user.active_roles.map((role) => (
              <Text key={role} style={styles.roleChip}>
                {roleLabel(role)}
              </Text>
            ))}
          </View>
        </View>
      </View>

      {/* Navigation */}
      <DrawerContentScrollView {...props} contentContainerStyle={styles.nav}>
        {sections.map((section, i) => (
          <View key={section.title ?? `section-${i}`}>
            {section.title && (
              <>
                <View style={styles.divider} />
                <Text style={styles.sectionTitle}>{section.title}</Text>
              </>
            )}
            {section.items.map((item) => (
              <NavItem
                key={item.key}
                item={item}
                active={itemPath(item.href) === currentPath}
                onPress={() => open(item)}
              />
            ))}
          </View>
        ))}
      </DrawerContentScrollView>

      {/* Bottom section */}
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {sidebarFooter.map((item) => (
          <NavItem
            key={item.key}
            item={item}
            alert={item.key === 'tasks' && pendingTasks > 0}
            active={itemPath(item.href) === currentPath}
            onPress={() => open(item)}
          />
        ))}
        <Pressable onPress={confirmSignOut} accessibilityRole="button">
          {({ pressed }) => (
              <View style={[styles.item, pressed && styles.logoutPressed]}>
                <FontAwesome6
                    name="right-from-bracket"
                    size={16}
                    color={pressed ? Brand.danger : Brand.slate400}
                    style={styles.itemIcon}
                />
                <Text style={[styles.itemLabel, pressed && { color: Brand.danger }]}>Logout</Text>
              </View>
          )}
        </Pressable>
      </View>
    </View>
  );
}

function NavItem({ item, active, alert, onPress }: { item: SidebarItem; active: boolean; alert?: boolean; onPress: () => void }) {
  const webOnly = !item.href && !!item.webPath;

  return (
      <Pressable
          onPress={onPress}
          accessibilityRole={webOnly ? 'link' : 'button'}
          accessibilityState={{ selected: active }}
          accessibilityHint={webOnly ? 'Dibuka di versi web' : undefined}>
        {({ pressed }) => (
            <View style={[styles.item, active && styles.itemActive, pressed && !active && styles.itemPressed]}>
              <FontAwesome6
                  name={item.icon as IconName}
                  size={16}
                  color={active ? Brand.green : Brand.slate400}
                  style={styles.itemIcon}
              />
              <Text style={[styles.itemLabel, active && styles.itemLabelActive]} numberOfLines={1}>
                {item.label}
              </Text>
              {alert && <View style={styles.alertDot} accessibilityLabel="Ada dokumen yang belum ditandatangani" />}
              {active && <View style={styles.activeDot} />}
              {webOnly && <FontAwesome6 name="arrow-up-right-from-square" size={11} color={Brand.slate400} />}
            </View>
        )}
      </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Brand.white },

  logoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: Brand.slate200,
  },
  logo: { height: 48, width: 140, marginVertical: 14 },
  close: { position: 'absolute', right: 12, bottom: 22, padding: 6 },

  userBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 20,
    backgroundColor: Brand.slate50,
    borderBottomWidth: 1,
    borderBottomColor: Brand.slate200,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: Brand.white, fontSize: 18, fontWeight: '600' },
  userText: { flex: 1, minWidth: 0 },
  userName: { fontSize: 14, fontWeight: '600', color: Brand.slate900 },
  roles: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 },
  roleChip: {
    fontSize: 11,
    color: Brand.slate500,
    backgroundColor: Brand.slate100,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    overflow: 'hidden',
  },

  nav: { paddingHorizontal: 12, paddingTop: 16, paddingBottom: 16 },
  divider: { height: 1, backgroundColor: Brand.slate200, marginVertical: 14 },
  sectionTitle: {
    paddingHorizontal: 12,
    marginBottom: 6,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1,
    color: Brand.slate400,
  },

  item: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 2,
  },
  itemActive: {
    backgroundColor: 'rgba(27, 179, 121, 0.10)',
    borderRightWidth: 2,
    borderRightColor: Brand.green,
  },
  itemPressed: { backgroundColor: Brand.slate50 },
  itemIcon: { width: 22, textAlign: 'center', marginRight: 12 },
  itemLabel: { flex: 1, fontSize: 14, fontWeight: '500', color: Brand.slate600 },
  itemLabelActive: { color: Brand.green },
  activeDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Brand.green },
  alertDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Brand.danger, marginRight: 6 },

  footer: {
    paddingHorizontal: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Brand.slate200,
  },
  logoutPressed: { backgroundColor: Brand.dangerBg },
});
