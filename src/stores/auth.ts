import * as Device from 'expo-device';
import {Platform} from 'react-native';
import {create} from 'zustand';

import {queryClient} from '@/lib/query-client';
import {ApiError, apiRequest, setTokenGetter, type LoginResponse, type User} from '@/services/api';
import {secureStorage} from '@/storage/secure-storage';

const TOKEN_KEY = 'jars.auth.token';

type AuthState = {
    /** True until the saved token has been checked on app start. */
    isLoading: boolean;
    token: string | null;
    user: User | null;
    /** Check the token saved on the device. Call once on app start. */
    restore: () => Promise<void>;
    signIn: (username: string, password: string) => Promise<void>;
    signOut: () => Promise<void>;
    /** Reload the user (roles, modules) from the server. */
    refreshUser: () => Promise<void>;
};

function deviceName(): string {
    const name = Device.deviceName || Device.modelName || Platform.OS;
    return `JARS Mobile - ${name}`.slice(0, 100);
}

function isAuthError(e: unknown): boolean {
    return e instanceof ApiError && (e.status === 401 || e.status === 403);
}

export const useAuth = create<AuthState>()((set, get) => {
    async function clearSession() {
        await secureStorage.remove(TOKEN_KEY);
        set({token: null, user: null});
        // Drop cached server data, so the next user never sees the previous user's data.
        queryClient.clear();
    }

    return {
        isLoading: true,
        token: null,
        user: null,

        restore: async () => {
            try {
                const saved = await secureStorage.get(TOKEN_KEY);
                if (!saved) return;

                const res = await apiRequest<{ data: User }>('/auth/me', {token: saved});
                set({token: saved, user: res.data});
            } catch (e) {
                // Expired/revoked token or deactivated account: back to login.
                // Offline: also back to login, since nothing works without the server.
                if (isAuthError(e)) await secureStorage.remove(TOKEN_KEY);
            } finally {
                set({isLoading: false});
            }
        },

        signIn: async (username, password) => {
            const res = await apiRequest<LoginResponse>('/auth/login', {
                method: 'POST',
                body: {username: username.trim(), password, device_name: deviceName()},
            });
            await secureStorage.set(TOKEN_KEY, res.token);
            set({token: res.token, user: res.user});
        },

        signOut: async () => {
            try {
                if (get().token) await apiRequest('/auth/logout', {method: 'POST'});
            } catch {
                // Logging out locally is enough if the server cannot be reached.
            }
            await clearSession();
        },

        refreshUser: async () => {
            if (!get().token) return;
            try {
                const res = await apiRequest<{ data: User }>('/auth/me');
                set({user: res.data});
            } catch (e) {
                if (isAuthError(e)) {
                    await clearSession();
                    return;
                }
                throw e;
            }
        },
    };
});

// Every request through the axios client sends the signed-in token.
setTokenGetter(() => useAuth.getState().token);
