import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import {Platform} from 'react-native';

import {apiRequest} from '@/services/api';

const REPORT_TIMEOUT_MS = 10000;

/**
 * Sends an unexpected error to aergas (POST /client-errors), where it lands in the `mobile` log
 * readable in the web Log Viewer. Fire and forget: it never throws, also offline.
 * Only the error itself is sent, never passwords, tokens or form data.
 */
export function reportClientError(context: string, error: unknown): void {
    const err = error instanceof Error ? error : null;

    apiRequest('/client-errors', {
        method: 'POST',
        timeout: REPORT_TIMEOUT_MS,
        body: {
            context,
            name: err?.name.slice(0, 100) ?? null,
            message: (err?.message || String(error)).slice(0, 1000),
            stack: err?.stack?.slice(0, 5000) ?? null,
            platform: Platform.OS,
            app_version: Constants.expoConfig?.version ?? null,
            update_id: Updates.updateId,
        },
    }).catch(() => {
        // Reporting must never cause a second error.
    });
}
