import {create, isAxiosError, type AxiosRequestConfig, type Method} from 'axios';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import {Platform} from 'react-native';

/**
 * Server base URL (without /api).
 * 1. EXPO_PUBLIC_API_URL from .env.local, if set (staging / production).
 * 2. Development: the laptop running Laravel, on EXPO_PUBLIC_API_PORT (default 8000).
 *    - web preview:       localhost
 *    - Android emulator:  10.0.2.2 (the emulator's alias for the host machine)
 *    - real phone:        the laptop's LAN IP, taken from the Expo dev server
 */
function resolveBaseUrl(): string {
    const fromEnv = process.env.EXPO_PUBLIC_API_URL?.trim();
    if (fromEnv) return fromEnv.replace(/\/+$/, '');

    const port = process.env.EXPO_PUBLIC_API_PORT?.trim() || '8000';

    if (Platform.OS === 'web') return `http://localhost:${port}`;
    if (Platform.OS === 'android' && !Device.isDevice) return `http://10.0.2.2:${port}`;

    const host = Constants.expoConfig?.hostUri?.split(':')[0];
    return `http://${host ?? 'localhost'}:${port}`;
}

export const API_BASE_URL = resolveBaseUrl();

export class ApiError extends Error {
    constructor(
        message: string,
        public status: number,
        public errors: Record<string, string[]> = {},
    ) {
        super(message);
    }

    /** First message per field, for showing under inputs. */
    fieldError(field: string): string | undefined {
        return this.errors[field]?.[0];
    }
}

/** Returns the signed-in token. Set by the auth store, so this file does not import it (no import cycle). */
let tokenGetter: () => string | null = () => null;

export function setTokenGetter(getter: () => string | null): void {
    tokenGetter = getter;
}

export const http = create({
    baseURL: `${API_BASE_URL}/api/v1`,
    headers: {Accept: 'application/json'},
});

// Attach the Bearer token, unless the caller already set one.
http.interceptors.request.use((config) => {
    const token = tokenGetter();
    if (token && !config.headers.Authorization) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

// Turn every failure into an ApiError, so screens only handle one error type.
http.interceptors.response.use(
    (response) => response,
    (error: unknown) => {
        if (!isAxiosError(error) || !error.response) {
            return Promise.reject(new ApiError('Tidak dapat terhubung ke server. Periksa koneksi internet Anda.', 0));
        }

        const {status, data} = error.response;
        const message =
            status === 429
                ? 'Terlalu banyak percobaan. Coba lagi dalam satu menit.'
                : (data?.message as string) || `Terjadi kesalahan (${status}).`;
        return Promise.reject(new ApiError(message, status, data?.errors ?? {}));
    },
);

type Options = {
    method?: Method;
    /** Overrides the signed-in token, e.g. while checking a saved token on app start. */
    token?: string | null;
    body?: unknown;
    headers?: Record<string, string>;
};

export async function apiRequest<T>(path: string, {method = 'GET', token, body, headers}: Options = {}): Promise<T> {
    const isForm = typeof FormData !== 'undefined' && body instanceof FormData;

    const config: AxiosRequestConfig = {
        url: path,
        method,
        data: body,
        headers: {
            ...(token ? {Authorization: `Bearer ${token}`} : {}),
            // React Native builds the multipart body and boundary itself; axios must not serialize it.
            ...(isForm ? {'Content-Type': 'multipart/form-data'} : {}),
            ...headers,
        },
        ...(isForm ? {transformRequest: (data: unknown) => data} : {}),
    };

    const res = await http.request<T>(config);
    return res.data;
}

// ---------- Types matching the aergas API ----------

export type InputModule = {
    key: 'customers' | 'sk' | 'sr' | 'gas_in' | 'jalur_lowering' | 'jalur_joint' | string;
    title: string;
    action: string;
    description: string;
    /** Font Awesome 6 icon name, same as on the web. */
    icon: string;
    /** false = only available on the web for now. */
    mobile: boolean;
};

export type User = {
    id: number;
    name: string;
    full_name: string | null;
    username: string;
    email: string | null;
    role: string | null;
    active_roles: string[];
    last_login: string | null;
    permissions: Record<string, boolean>;
    modules: InputModule[];
    projects: { id: number; nama_proyek: string }[];
};

export type LoginResponse = {
    success: true;
    token: string;
    token_type: 'Bearer';
    expires_at: string | null;
    user: User;
};

/** Active announcement from the super admin, shown as a popup. */
export type Broadcast = {
    id: number;
    title: string | null;
    message: string | null;
    display_mode: 'once' | 'every_login';
    expires_at: string | null;
    /** Path on the API host (needs the Bearer token), or null. */
    image_path: string | null;
};

export type Paginated<T> = {
    data: T[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
}
