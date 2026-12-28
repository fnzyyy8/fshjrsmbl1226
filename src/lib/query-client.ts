import {dehydrate, focusManager, hydrate, onlineManager, QueryClient, type DehydratedState} from '@tanstack/react-query';
import {File, Paths} from 'expo-file-system';
import * as Network from 'expo-network';
import {AppState, Platform, type AppStateStatus} from 'react-native';

import {ApiError} from '@/services/api';

const QUERY_CACHE_KEY = 'jars.query.cache';
const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const CACHE_WRITE_DEBOUNCE_MS = 400;
const isWeb = Platform.OS === 'web';

type PersistedQueryCache = {
    userId: number;
    savedAt: number;
    state: DehydratedState;
};

/**
 * One cache for all server data (TanStack Query).
 * Screens call hooks from `src/domains/<name>/queries.ts`; see PROJECT_DIRECTION.md section 9.
 */
export const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            // Data counts as fresh for 30 s: switching screens does not refetch right away.
            staleTime: 30_000,
            // Keep hydrated/fetched data in memory for 24 h so offline sessions stay populated.
            gcTime: 24 * 60 * 60 * 1000,
            // Retry only offline (0) and server (5xx) errors. 401/403/404/422 will not fix themselves.
            retry: (failureCount, error) => {
                const status = error instanceof ApiError ? error.status : 0;
                return failureCount < 2 && (status === 0 || status >= 500);
            },
        },
        mutations: {
            retry: false,
        },
    },
});

let activeCacheUserId: number | null = null;
let persistTimer: ReturnType<typeof setTimeout> | undefined;

function cacheFile(): File {
    return new File(Paths.document, 'query-cache.json');
}

async function readCacheFile(): Promise<PersistedQueryCache | null> {
    try {
        if (isWeb) {
            const raw = globalThis.localStorage?.getItem(QUERY_CACHE_KEY);
            return raw ? (JSON.parse(raw) as PersistedQueryCache) : null;
        }
        const file = cacheFile();
        return file.exists ? (JSON.parse(await file.text()) as PersistedQueryCache) : null;
    } catch {
        return null;
    }
}

async function writeCacheFile(payload: PersistedQueryCache): Promise<void> {
    try {
        const serialized = JSON.stringify(payload);
        if (isWeb) {
            globalThis.localStorage?.setItem(QUERY_CACHE_KEY, serialized);
            return;
        }
        const file = cacheFile();
        if (!file.exists) file.create();
        await file.write(serialized);
    } catch {
        // Non-fatal: cache simply stays in memory.
    }
}

async function deleteCacheFile(): Promise<void> {
    try {
        if (isWeb) {
            globalThis.localStorage?.removeItem(QUERY_CACHE_KEY);
            return;
        }
        const file = cacheFile();
        if (file.exists) file.delete();
    } catch {
        // Already gone.
    }
}

function schedulePersist(): void {
    if (activeCacheUserId === null) return;
    const userId = activeCacheUserId;
    clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
        if (activeCacheUserId !== userId) return;
        const state = dehydrate(queryClient, {
            // The form's customer data may come from secureStorage: it is not written to this plain file.
            shouldDehydrateQuery: (q) => q.state.status === 'success'
                && !(q.queryKey[0] === 'customers' && q.queryKey[1] === 'lookup'),
        });
        void writeCacheFile({userId, savedAt: Date.now(), state});
    }, CACHE_WRITE_DEBOUNCE_MS);
}

queryClient.getQueryCache().subscribe((event) => {
    if (activeCacheUserId === null) return;
    if (event.type === 'updated' && event.query.state.status === 'success') {
        schedulePersist();
    } else if (event.type === 'removed') {
        schedulePersist();
    }
});

/** Enables disk persistence for `userId` and restores previously cached queries (projects, regions, customers). */
export async function restoreQueryCache(userId: number): Promise<void> {
    activeCacheUserId = userId;
    const cached = await readCacheFile();
    if (!cached || cached.userId !== userId) return;
    if (Date.now() - cached.savedAt > CACHE_MAX_AGE_MS) {
        await deleteCacheFile();
        return;
    }
    hydrate(queryClient, cached.state);
}

/** Clears both in-memory and persisted query caches (e.g. on sign-out or 401). */
export async function clearPersistedQueryCache(): Promise<void> {
    activeCacheUserId = null;
    clearTimeout(persistTimer);
    queryClient.clear();
    await deleteCacheFile();
}

// Web: TanStack Query already watches the browser's online/offline events itself.
// expo-network needs `window`, which does not exist when a web page is rendered on the server.
// Online/offline from expo-network: paused queries resume when the connection is back.
if (!isWeb) onlineManager.setEventListener((setOnline) => {
    Network.getNetworkStateAsync()
        .then((state) => setOnline(!!state.isConnected))
        .catch(() => {
            // getNetworkStateAsync can reject on some platforms: keep the default (online).
        });
    const subscription = Network.addNetworkStateListener((state) => setOnline(!!state.isConnected));
    return () => subscription.remove();
});

// App back in the foreground = "window focus": stale queries refetch.
function onAppStateChange(status: AppStateStatus) {
    if (Platform.OS !== 'web') focusManager.setFocused(status === 'active');
}

AppState.addEventListener('change', onAppStateChange);
