import { Drawer } from 'expo-router/drawer';

import { BroadcastPopup } from '@/components/broadcast-popup';
import { OfflineBanner } from '@/components/offline-banner';
import { Sidebar } from '@/components/sidebar';
import { Brand } from '@/constants/brand';
import { OfflineSyncProvider } from '@/lib/offline-sync';
import { usePushRegistration } from '@/lib/use-push-registration';

/** Signed-in area: screens with the sidebar (drawer) and a hamburger button. */
export default function AppDrawerLayout() {
  // Push notifications for new broadcasts, also when the app is closed
  usePushRegistration();

  return (
    <OfflineSyncProvider>
      <Drawer
        drawerContent={(props) => <Sidebar {...props} />}
        screenOptions={{
          headerStyle: { backgroundColor: Brand.navy },
          headerTintColor: Brand.white,
          headerTitleStyle: { fontWeight: '600' },
          drawerStyle: { width: 288 },
          drawerType: 'front',
          overlayColor: 'rgba(75, 85, 99, 0.75)',
          sceneStyle: { backgroundColor: Brand.slate50 },
        }}>
        <Drawer.Screen name="index" options={{ title: 'Pilih Modul' }} />
        <Drawer.Screen name="customers" options={{ title: 'Data Calon Pelanggan' }} />
        <Drawer.Screen name="projects" options={{ title: 'Proyek' }} />
        <Drawer.Screen name="profile" options={{ title: 'My Profile' }} />
        <Drawer.Screen name="tasks" options={{ title: 'Tugas Anda' }} />
        <Drawer.Screen name="offline" options={{ title: 'Data Offline' }} />
        <Drawer.Screen name="device" options={{ title: 'Izin Aplikasi' }} />
        <Drawer.Screen name="page/[key]" options={{ title: 'JARS' }} />
      </Drawer>

      {/* Offline / unsent data status, sent automatically when the connection is back */}
      <OfflineBanner />

      {/* Active announcements from the super admin, same as the web popup */}
      <BroadcastPopup />
    </OfflineSyncProvider>
  );
}
