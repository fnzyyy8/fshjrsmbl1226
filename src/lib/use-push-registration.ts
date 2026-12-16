import * as Notifications from 'expo-notifications';
import {useEffect} from 'react';

import {reportClientError} from '@/lib/error-report';
import {pushSupported, registerForPushNotifications} from '@/lib/push-notifications';
import {useAuth} from '@/stores/auth';

/**
 * Registers the phone for push notifications whenever someone is signed in (also after an app
 * restart, so a token Expo replaced is sent again). Errors are reported, never shown: pushes are
 * a convenience, the broadcast popup still loads by itself when the app opens.
 */
export function usePushRegistration(): void {
    const {token, user} = useAuth();
    const userId = user?.id;

    useEffect(() => {
        // Expo Go / emulator / web: no remote push (addPushTokenListener throws in Expo Go on Android).
        if (!token || !userId || !pushSupported()) return;

        // Device (FCM) token seen last. getExpoPushTokenAsync() fetches the device token too, and that
        // fires the listener below with the same value: re-registering on it would loop forever.
        let lastDeviceToken: string | null = null;

        Notifications.getDevicePushTokenAsync()
            .then(({data}) => {
                lastDeviceToken = String(data);
            })
            .catch(() => {})
            .finally(() => {
                registerForPushNotifications().catch((e) => reportClientError('push-register', e));
            });

        // Expo push tokens rarely change, but when they do the server must get the new one.
        // (Permission is already granted then, so this asks nothing.)
        // Guarded: should an Expo Go build slip past pushSupported(), the throw must not crash the app.
        let sub: Notifications.EventSubscription | null = null;
        try {
            sub = Notifications.addPushTokenListener(({data}) => {
                const deviceToken = String(data);
                if (deviceToken === lastDeviceToken) return;
                lastDeviceToken = deviceToken;
                registerForPushNotifications().catch((e) => reportClientError('push-token-refresh', e));
            });
        } catch (e) {
            reportClientError('push-token-listener', e);
        }

        return () => sub?.remove();
    }, [token, userId]);
}
