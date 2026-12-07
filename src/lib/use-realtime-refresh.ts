import {useEffect, useRef} from "react";
import {AppState} from "react-native";

import {listenPrivate, realtimeEnabled} from "@/lib/realtime";
import {useAuth} from "@/stores/auth";

/** While realtime is not connected (Reverb down, no signal), reload this often instead. */
const FALLBACK_POLL_MS = 15_000;

/**
 * Calls `onChange` when the server broadcasts `event` on `channel` (Laravel Reverb), so a list
 * reloads by itself after someone changes data on the web or another phone.
 *
 * Without a realtime connection it still keeps the list fresh: it reloads every 15 s while
 * disconnected and once more when the connection comes back (events sent meanwhile are lost).
 */
export function useRealtimeRefresh(channel: string, event: string, onChange: () => void, delayMs = 1000): void {
    const {token} = useAuth()
    const onChangeRef = useRef(onChange);

    useEffect(() => {
        onChangeRef.current = onChange;
    })

    useEffect(() => {
        if (!token) return;

        let timer: ReturnType<typeof setTimeout> | undefined;
        let poll: ReturnType<typeof setInterval> | undefined;
        let wasConnected = false;

        const refresh = () => onChangeRef.current();
        const startPolling = () => {
            poll ??= setInterval(() => {
                if (AppState.currentState === 'active') refresh();
            }, FALLBACK_POLL_MS);
        };
        const stopPolling = () => {
            clearInterval(poll);
            poll = undefined;
        };

        // Not connected yet: poll until the subscription succeeds.
        startPolling();
        if (!realtimeEnabled) return stopPolling;

        const stop = listenPrivate(token, channel, event, () => {
            // Several changes in a row (e.g. bulk delete) cause one reload.
            clearTimeout(timer);
            timer = setTimeout(refresh, delayMs)
        }, (connected) => {
            if (connected) {
                stopPolling();
                // Reconnected: catch up on changes made while disconnected.
                if (wasConnected) refresh();
                wasConnected = true;
            } else {
                startPolling();
            }
        })

        return () => {
            clearTimeout(timer);
            stopPolling();
            stop();
        }
    }, [token, channel, event, delayMs])
}
