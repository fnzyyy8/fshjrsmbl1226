import * as Updates from 'expo-updates';
import {useEffect, useState} from 'react';

/** Never block app start longer than this on a slow network. */
const CHECK_TIMEOUT_MS = 8000;
const DOWNLOAD_TIMEOUT_MS = 30000;

export type ForceUpdateState = 'checking' | 'updating' | 'done';

const updatesActive = !__DEV__ && Updates.isEnabled;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
    return Promise.race([promise, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);
}

/**
 * On app start, download and apply a waiting EAS update before the user can do anything.
 * Offline or slow: gives up after the timeouts and runs the code already on the phone
 * (a download still in progress is applied on the next start).
 */
export function useForceUpdate(): ForceUpdateState {
    const [state, setState] = useState<ForceUpdateState>(updatesActive ? 'checking' : 'done');

    useEffect(() => {
        if (!updatesActive) return;
        (async () => {
            try {
                const check = await withTimeout(Updates.checkForUpdateAsync(), CHECK_TIMEOUT_MS);
                if (!check?.isAvailable) return;
                setState('updating');
                const fetched = await withTimeout(Updates.fetchUpdateAsync(), DOWNLOAD_TIMEOUT_MS);
                if (fetched?.isNew) await Updates.reloadAsync();
            } catch {
                // Offline or update server down: keep running the code already on the phone.
            } finally {
                setState('done');
            }
        })();
    }, []);

    return state;
}
