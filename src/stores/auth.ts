import * as Device from 'expo-device';
import {File, Paths} from 'expo-file-system';
import {Platform} from 'react-native';
import {create} from 'zustand';

import {unregisterPushNotifications} from '@/lib/push-notifications';
import {clearPersistedQueryCache, restoreQueryCache} from '@/lib/query-client';
import {ApiError, apiRequest, setTokenGetter, setUnauthorizedHandler, type LoginResponse, type User} from '@/services/api';
import {secureStorage} from '@/storage/secure-storage';

const TOKEN_KEY = 'jars.auth.token';
const USER_CACHE_KEY = 'jars.auth.user';
const isWeb = Platform.OS === 'web';

type AuthState = {
    /** True until the saved token has been checked on app start. */
    isLoading: boolean;
    token: string | null;
    user: User | null;
    /** Check the token saved on the device. Call once on app start. */
    restore: () => Promise<void>;
    signIn: (username: string, password: string) => Promise<void>;
    signOut: () => Promise<void>;
    /** Clear local session without calling /auth/logout (e.g. on 401 Unauthorized). */
    invalidateSession: () => Promise<void>;
    /** Reload the user (roles, modules) from the server. */
    refreshUser: () => Promise<void>;
};

function deviceName(): string {
    const name = Device.deviceName || Device.modelName || Platform.OS;
    return `JARS Mobile - ${name}`.slice(0, 100);
}

/** On /auth/me, 401 means invalid/expired token and 403 means inactive/roleless account. */
function isSessionInvalidError(e: unknown): boolean {
    return e instanceof ApiError && (e.status === 401 || e.status === 403);
}

function userCacheFile(): File {
    return new File(Paths.document, 'auth-user.json');
}

async function readCachedUser(): Promise<User | null> {
    try {
        if (isWeb) {
            const raw = globalThis.localStorage?.getItem(USER_CACHE_KEY);
            return raw ? (JSON.parse(raw) as User) : null;
        }
        const file = userCacheFile();
        return file.exists ? (JSON.parse(await file.text()) as User) : null;
    } catch {
        return null;
    }
}

async function writeCachedUser(user: User): Promise<void> {
    try {
        if (isWeb) {
            globalThis.localStorage?.setItem(USER_CACHE_KEY, JSON.stringify(user));
            return;
        }
        const file = userCacheFile();
        if (!file.exists) file.create();
        await file.write(JSON.stringify(user));
    } catch {
        // Non-fatal: offline fallback simply will not be available.
    }
}

async function deleteCachedUser(): Promise<void> {
    try {
        if (isWeb) {
            globalThis.localStorage?.removeItem(USER_CACHE_KEY);
            return;
        }
        const file = userCacheFile();
        if (file.exists) file.delete();
    } catch {
        // Already gone.
    }
}

export const useAuth = create<AuthState>()((set, get) => {
    async function clearSession() {
        await Promise.all([secureStorage.remove(TOKEN_KEY), deleteCachedUser(), clearPersistedQueryCache()]);
        set({token: null, user: null});
    }

    return {
        isLoading: true,
        token: null,
        user: null,

        restore: async () => {
            try {
                const saved = await secureStorage.get(TOKEN_KEY);
                if (!saved) return;

                try {
                    const res = await apiRequest<{ data: User }>('/auth/me', {token: saved});
                    await writeCachedUser(res.data);
                    await restoreQueryCache(res.data.id);
                    set({token: saved, user: res.data});
                } catch (e) {
                    if (isSessionInvalidError(e)) {
                        await clearSession();
                        return;
                    }
                    // Offline or transient server error: restore last known user and cached queries.
                    const cachedUser = await readCachedUser();
                    if (cachedUser) {
                        await restoreQueryCache(cachedUser.id);
                        set({token: saved, user: cachedUser});
                    }
                }
            } finally {
                set({isLoading: false});
            }
        },

        signIn: async (username, password) => {
            const {data} = await apiRequest<LoginResponse>('/auth/login', {
                method: 'POST',
                body: {username: username.trim(), password, device_name: deviceName()},
            });
            await Promise.all([
                secureStorage.set(TOKEN_KEY, data.token),
                writeCachedUser(data.user),
                restoreQueryCache(data.user.id),
            ]);
            set({token: data.token, user: data.user});
        },

        signOut: async () => {
            try {
                if (get().token) {
                    // Before /auth/logout: removing the phone's push token needs the signed-in token.
                    await unregisterPushNotifications();
                    await apiRequest('/auth/logout', {method: 'POST'});
                }
            } catch {
                // Logging out locally is enough if the server cannot be reached.
            }
            await clearSession();
        },

        invalidateSession: async () => {
            await clearSession();
        },

        refreshUser: async () => {
            if (!get().token) return;
            try {
                const res = await apiRequest<{ data: User }>('/auth/me');
                await writeCachedUser(res.data);
                set({user: res.data});
            } catch (e) {
                if (isSessionInvalidError(e)) {
                    await clearSession();
                    return;
                }
                throw e;
            }
        },
    };
});

// Every request through the axios client sends the signed-in token and clears the session on 401.
setTokenGetter(() => useAuth.getState().token);
setUnauthorizedHandler(() => useAuth.getState().invalidateSession());
