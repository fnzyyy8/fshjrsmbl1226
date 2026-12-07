import * as SecureStore from 'expo-secure-store';
import {Platform} from 'react-native';

/**
 * Token storage: the device keychain/keystore on Android and iOS.
 * expo-secure-store has no web implementation, so the web preview falls back
 * to localStorage (development only).
 */
export const secureStorage = {
    async get(key: string): Promise<string | null> {
        if (Platform.OS === 'web') return globalThis.localStorage?.getItem(key) ?? null;
        return SecureStore.getItemAsync(key);
    },
    async set(key: string, value: string): Promise<void> {
        if (Platform.OS === 'web') {
            globalThis.localStorage?.setItem(key, value);
            return;
        }
        await SecureStore.setItemAsync(key, value);
    },
    async remove(key: string): Promise<void> {
        if (Platform.OS === 'web') {
            globalThis.localStorage?.removeItem(key);
            return;
        }
        await SecureStore.deleteItemAsync(key);
    },
};
