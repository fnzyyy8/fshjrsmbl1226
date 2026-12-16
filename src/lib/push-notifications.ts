import {isRunningInExpoGo} from 'expo';
import Constants, {ExecutionEnvironment} from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import {AndroidImportance} from 'expo-notifications';
import {Platform} from 'react-native';

import {apiRequest} from '@/services/api';
import {secureStorage} from '@/storage/secure-storage';

/**
 * Push notifications (Expo push service): aergas sends one when the super admin creates
 * a broadcast (App\Jobs\SendBroadcastPush), so field users see it with the app closed.
 * Docs: https://docs.expo.dev/versions/v58.0.0/sdk/notifications/
 */

/** Android channel the server sends to (SendBroadcastPush::CHANNEL_ID); without it nothing is shown. */
export const BROADCAST_CHANNEL_ID = 'broadcasts';

/** The Expo push token last sent to aergas, so logout can remove it again. */
const PUSH_TOKEN_KEY = 'jars.push.token';

/** Data the server puts in a broadcast notification. */
export type PushData = {type?: string; broadcast_id?: number};

// While the app is open a notification still shows as a banner (the popup appears as well).
if (Platform.OS !== 'web') {
    Notifications.setNotificationHandler({
        handleNotification: async () => ({
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: true,
            shouldSetBadge: false,
        }),
    });
}

/** True when the notification is about a broadcast (opens the broadcast popup). */
export function isBroadcastNotification(notification: Notifications.Notification): boolean {
    return (notification.request.content.data as PushData | undefined)?.type === 'broadcast';
}

/**
 * Push works only on a real phone with an installed build: not on web, not on an emulator, and not
 * in Expo Go (SDK 53+ removed remote push there; on Android the push-token APIs even throw).
 */
export function pushSupported(): boolean {
    // Both checks: executionEnvironment alone did not catch every Expo Go build.
    return Platform.OS !== 'web'
        && Device.isDevice
        && !isRunningInExpoGo()
        && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
}

/**
 * Asks for permission (once), gets this phone's Expo push token and sends it to aergas.
 * Returns false when the user said no or the phone cannot receive pushes. Throws on network errors.
 */
export async function registerForPushNotifications(): Promise<boolean> {
    if (!pushSupported()) return false;

    // Android 13+: the channel must exist before the token is requested, or no permission prompt appears.
    if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync(BROADCAST_CHANNEL_ID, {
            name: 'Pengumuman',
            description: 'Pengumuman dari admin JARS',
            importance: AndroidImportance.HIGH,
        });
    }

    let {status} = await Notifications.getPermissionsAsync();
    if (status !== 'granted') {
        ({status} = await Notifications.requestPermissionsAsync());
    }
    if (status !== 'granted') return false;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const {data: pushToken} = await Notifications.getExpoPushTokenAsync({projectId});

    await sendPushToken(pushToken);
    return true;
}

/** Saves the token on aergas under the signed-in user. */
async function sendPushToken(pushToken: string): Promise<void> {
    await apiRequest('/push-tokens', {method: 'POST', body: {token: pushToken, platform: Platform.OS}});
    await secureStorage.set(PUSH_TOKEN_KEY, pushToken);
}

/** Stops pushes to this phone for the current user. Call before /auth/logout; never throws. */
export async function unregisterPushNotifications(): Promise<void> {
    try {
        const pushToken = await secureStorage.get(PUSH_TOKEN_KEY);
        if (!pushToken) return;
        await apiRequest('/push-tokens', {method: 'DELETE', body: {token: pushToken}});
        await secureStorage.remove(PUSH_TOKEN_KEY);
    } catch {
        // Offline: the token moves to the next account that signs in on this phone.
    }
}
