// JS stack (not the native one): its header is the same component the drawer pages use,
// so form screens and module pages get the same header height and title size.
import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import * as Sentry from '@sentry/react-native';
import {Stack} from 'expo-router/js-stack';
import * as SplashScreen from 'expo-splash-screen';
import {StatusBar} from 'expo-status-bar';
import * as Updates from 'expo-updates';
import {useEffect, useState} from 'react';
import {View} from 'react-native';

import {AppLoading} from '@/components/app-loading';
import {AppProviders} from '@/components/app-providers';
import {UpdateDialog} from '@/components/dialog/update-dialog';
import {Brand} from '@/constants/brand';
import {useLoadDrafts} from '@/domains/drafts/use-load-drafts';
import {useForceUpdate} from '@/lib/use-force-update';
import {useAuth} from '@/stores/auth';
import '../../global.css'

// Crash and error reports to sentry.io. Off in development and while no DSN is set
// (EXPO_PUBLIC_SENTRY_DSN in .env.local / EAS env). No personal data is sent.
const sentryDsn = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim();
Sentry.init({
    dsn: sentryDsn,
    enabled: !!sentryDsn && !__DEV__,
    environment: Updates.channel || 'development',
    sendDefaultPii: false,
    tracesSampleRate: 0.1,
});

SplashScreen.preventAutoHideAsync();

/** Keep the loading screen up at least this long, so the logo does not just flash by. */
const MIN_LOADING_MS = 1200;

function RootNavigator() {
    const {isLoading, user} = useAuth();
    const [minTimePassed, setMinTimePassed] = useState(false);
    const update = useForceUpdate();
    useLoadDrafts();

    // Check the token saved on the device once, on app start.
    useEffect(() => {
        useAuth.getState().restore();
    }, []);

    useEffect(() => {
        // The in-app loading screen takes over from the native splash, which looks the same.
        SplashScreen.hideAsync();
        const timer = setTimeout(() => setMinTimePassed(true), MIN_LOADING_MS);
        return () => clearTimeout(timer);
    }, []);

    // While the saved session is checked, and while a waiting update is installed.
    if (update !== 'done' || isLoading || !minTimePassed) {
        return <AppLoading message={update === 'updating' ? 'Memperbarui aplikasi…' : undefined}/>;
    }

    return (
        <>
            <Stack
                screenOptions={{
                    headerTintColor: Brand.white,
                    headerStyle: {backgroundColor: Brand.navy},
                    headerTitleStyle: {fontWeight: '600'},
                    cardStyle: {backgroundColor: Brand.slate50},
                    headerBackImage: ({tintColor}) => (
                        <FontAwesome6 name="arrow-left" size={20} color={tintColor}/>
                    ),
                }}>
                {/* Signed out: only the login screen exists */}
                <Stack.Protected guard={!user}>
                    <Stack.Screen name="login" options={{headerShown: false}}/>
                </Stack.Protected>

                {/* Signed in */}
                <Stack.Protected guard={!!user}>
                    {/* Screens with the sidebar */}
                    <Stack.Screen name="(app)" options={{headerShown: false}}/>
                    <Stack.Screen name="module/[key]" options={{title: 'Modul'}}/>
                    <Stack.Screen name="projects/create" options={{title: 'Tambah Proyek'}}/>
                    <Stack.Screen name="projects/edit/[id]" options={{title: 'Edit Proyek'}}/>
                    <Stack.Screen name="customers/create" options={{title: 'Tambah Calon Pelanggan'}}/>
                    <Stack.Screen name="customers/[reff]" options={{title: 'Detail Pelanggan'}}/>
                    <Stack.Screen name="customers/edit/[reff]" options={{title: 'Edit Pelanggan'}}/>
                    <Stack.Screen name="signatures/[reff]/[baType]" options={{title: 'Tanda Tangan BA'}}/>
                    <Stack.Screen name="profile-signature" options={{title: 'Tanda Tangan Saya'}}/>
                    <Stack.Screen name="work/[reff]" options={{title: 'Pelanggan'}}/>
                    <Stack.Screen name="create/[module]" options={{title: 'Tambah Data'}}/>
                    <Stack.Screen name="edit/[module]/[id]" options={{title: 'Edit Data'}}/>
                    <Stack.Screen name="detail/[module]/[id]" options={{title: 'Detail'}}/>
                    <Stack.Screen name="sync-failed" options={{title: 'Gagal Kirim'}}/>
                    <Stack.Screen name="sync-failed/[id]" options={{title: 'Perbaiki Data'}}/>
                    <Stack.Screen name="photos/[module]" options={{title: 'Dokumentasi'}}/>
                    <Stack.Screen name="material/[module]" options={{title: 'Material'}}/>
                    <Stack.Screen name="ba-step/[module]" options={{title: 'Tanda Tangan BA'}}/>
                </Stack.Protected>
            </Stack>
            <UpdateDialog/>
        </>
    );
}

function RootLayout() {
    return (
        <AppProviders>
            {/* Navy behind everything: the strip under the status bar (battery, clock) is never
                left white, it always matches the header. Screens draw their own background on top. */}
            <View style={{flex: 1, backgroundColor: Brand.navy}}>
                <StatusBar style="light"/>
                <RootNavigator/>
            </View>
        </AppProviders>
    );
}

// Catches render crashes and reports them with the component stack.
export default Sentry.wrap(RootLayout);
