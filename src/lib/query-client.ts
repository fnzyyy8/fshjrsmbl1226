import {focusManager, onlineManager, QueryClient} from '@tanstack/react-query';
import * as Network from 'expo-network';
import {AppState, Platform, type AppStateStatus} from 'react-native';

import {ApiError} from '@/services/api';

/**
 * One cache for all server data (TanStack Query).
 * Screens call hooks from `src/domains/<name>/queries.ts`; see PROJECT_DIRECTION.md section 9.
 */
export const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            // Data counts as fresh for 30 s: switching screens does not refetch right away.
            staleTime: 30_000,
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

// Web: TanStack Query already watches the browser's online/offline events itself.
// expo-network needs `window`, which does not exist when a web page is rendered on the server.
const isWeb = Platform.OS === 'web';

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
