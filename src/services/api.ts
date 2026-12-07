import {create, isAxiosError, isCancel, type AxiosRequestConfig, type Method} from 'axios';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import {Platform} from 'react-native';

const isProd = typeof __DEV__ !== 'undefined' ? !__DEV__ : process.env.NODE_ENV === 'production';

const DEFAULT_TIMEOUT_MS = 20_000;
const UPLOAD_TIMEOUT_MS = 60_000;

/**
 * Server base URL (without /api).
 * 1. EXPO_PUBLIC_API_URL from .env.local / EAS env (required in production; must be HTTPS).
 * 2. Development only: the laptop running Laravel, on EXPO_PUBLIC_API_PORT (default 8000).
 *    - web preview:       localhost
 *    - Android emulator:  10.0.2.2 (the emulator's alias for the host machine)
 *    - real phone:        the laptop's LAN IP, taken from the Expo dev server
 */
function resolveBaseUrl(): string {
    const fromEnv = process.env.EXPO_PUBLIC_API_URL?.trim();
    if (fromEnv) {
        const normalized = fromEnv.replace(/\/+$/, '');
        if (isProd && /^http:\/\//i.test(normalized)) {
            console.warn('[API] EXPO_PUBLIC_API_URL menggunakan HTTP pada build rilis; Android rilis memblokir cleartext HTTP. Gunakan HTTPS.');
        }
        return normalized;
    }

    if (isProd) {
        console.error('[API] EXPO_PUBLIC_API_URL belum diatur untuk build rilis.');
        return '';
    }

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
let unauthorizedHandler: (() => void | Promise<void>) | null = null;
let handlingUnauthorized = false;

export function setTokenGetter(getter: () => string | null): void {
    tokenGetter = getter;
}

/** Registers the callback invoked when an authenticated request fails with 401. */
export function setUnauthorizedHandler(handler: () => void | Promise<void>): void {
    unauthorizedHandler = handler;
}

function triggerUnauthorized(): void {
    if (!unauthorizedHandler || handlingUnauthorized) return;
    handlingUnauthorized = true;
    Promise.resolve(unauthorizedHandler())
        .catch(() => {})
        .finally(() => {
            handlingUnauthorized = false;
        });
}

export const http = create({
    baseURL: `${API_BASE_URL}/api/v1`,
    timeout: DEFAULT_TIMEOUT_MS,
    headers: {Accept: 'application/json'},
});

// Reject misconfigured release builds clearly and attach the Bearer token unless already set.
http.interceptors.request.use((config) => {
    if (!API_BASE_URL) {
        return Promise.reject(
            new ApiError('Konfigurasi alamat server (EXPO_PUBLIC_API_URL) belum diatur untuk build rilis.', 0),
        );
    }

    const token = tokenGetter();
    if (token && !config.headers.Authorization) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

// Reject unexpected non-JSON payloads (e.g. Wi-Fi captive portals) and turn every failure into an ApiError.
http.interceptors.response.use(
    (response) => {
        const responseType = response.config.responseType;
        const expectsJson = !responseType || responseType === 'json';
        if (expectsJson && typeof response.data === 'string' && response.data.trim() !== '') {
            return Promise.reject(
                new ApiError('Respons server tidak valid (bukan JSON). Periksa koneksi atau portal Wi-Fi Anda.', 0),
            );
        }
        return response;
    },
    (error: unknown) => {
        if (isCancel(error) || (isAxiosError(error) && error.code === 'ERR_CANCELED')) {
            return Promise.reject(error);
        }

        if (!isAxiosError(error) || !error.response) {
            const isTimeout = isAxiosError(error) && (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT');
            return Promise.reject(
                new ApiError(
                    isTimeout
                        ? 'Koneksi ke server melebihi batas waktu. Coba lagi.'
                        : 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.',
                    0,
                ),
            );
        }

        const {status, data} = error.response;
        const payload =
            typeof data === 'object' && data !== null && !Array.isArray(data)
                ? (data as Record<string, unknown>)
                : null;
        const rawErrors = payload?.errors;
        const fieldErrors =
            typeof rawErrors === 'object' && rawErrors !== null && !Array.isArray(rawErrors)
                ? (rawErrors as Record<string, string[]>)
                : {};
        const rawMessage = typeof payload?.message === 'string' ? payload.message : null;

        const reqUrl = error.config?.url ?? '';
        const isAuthEndpoint = reqUrl.includes('/auth/login') || reqUrl.includes('/auth/logout');
        const hadAuthHeader = Boolean(error.config?.headers?.Authorization);

        if (status === 401 && !isAuthEndpoint && hadAuthHeader) {
            triggerUnauthorized();
        }

        const message =
            status === 429
                ? 'Terlalu banyak percobaan. Coba lagi dalam satu menit.'
                : status === 401 && !isAuthEndpoint
                    ? rawMessage || 'Sesi Anda telah berakhir. Silakan login kembali.'
                    : rawMessage || `Terjadi kesalahan (${status}).`;
        return Promise.reject(new ApiError(message, status, fieldErrors));
    },
);

type Options = {
    method?: Method;
    /** Overrides the signed-in token, e.g. while checking a saved token on app start. */
    token?: string | null;
    body?: unknown;
    params?: Record<string, unknown>;
    headers?: Record<string, string>;
    signal?: AbortSignal;
    /** Request timeout in ms (defaults to 20s, or 60s for multipart FormData uploads). */
    timeout?: number;
};

export async function apiRequest<T>(
    path: string,
    {method = 'GET', token, body, params, headers, signal, timeout}: Options = {},
): Promise<T> {
    const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
    const resolvedTimeout = timeout ?? (isForm ? UPLOAD_TIMEOUT_MS : undefined);

    const config: AxiosRequestConfig = {
        url: path,
        method,
        data: body,
        ...(params ? {params} : {}),
        ...(signal ? {signal} : {}),
        headers: {
            ...(token ? {Authorization: `Bearer ${token}`} : {}),
            // React Native builds the multipart body and boundary itself; axios must not serialize it.
            ...(isForm ? {'Content-Type': 'multipart/form-data'} : {}),
            ...headers,
        },
        ...(resolvedTimeout !== undefined ? {timeout: resolvedTimeout} : {}),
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

/** Login payload: inside `data` since the API v1 refactor, at the top level on older servers. */
export type LoginPayload = {
    token: string;
    token_type: 'Bearer';
    expires_at: string | null;
    user: User;
};

export type LoginResponse =
    | { success: true; message?: string; data: LoginPayload }
    | ({ success: true } & LoginPayload);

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
