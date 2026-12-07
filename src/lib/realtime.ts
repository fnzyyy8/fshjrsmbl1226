import {API_BASE_URL, ApiError, apiRequest} from '@/services/api'

/*
 * Realtime updates from Laravel Reverb over the Pusher protocol v7, using the WebSocket
 * built into React Native (no extra package).
 * Protocol: https://pusher.com/docs/channels/library_auth_reference/pusher-websockets-protocol/
 */

const APP_KEY = process.env.EXPO_PUBLIC_REVERB_APP_KEY?.trim() ?? '';
const DEV_PORT = process.env.EXPO_PUBLIC_REVERB_PORT?.trim() || '8080';

// Same host as the API: development swaps the Laravel port for Reverb's,
// production (no port in the URL) goes through nginx /app/.
const SOCKET_URL = API_BASE_URL.replace(/^http/, 'ws').replace(/:\d+$/, `:${DEV_PORT}`);
export const realtimeEnabled = APP_KEY !== '';

type PusherMessage = { event: string, channel?: string, data?: string }

/**
 * Listen to one event on a private channel. `onStatus(true)` once subscribed, `onStatus(false)` when the
 * connection drops (it reconnects by itself), so callers can fall back to reloading on a timer meanwhile.
 */
export function listenPrivate(
    token: string,
    channel: string,
    event: string,
    onEvent: () => void,
    onStatus?: (connected: boolean) => void,
): () => void {
    const channelName = `private-${channel}`;

    let socket: WebSocket | null = null;
    let stopped = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const send = (message: object) => socket?.send(JSON.stringify(message))

    async function handleMessage(message: PusherMessage) {
        switch (message.event) {
            case 'pusher:connection_established': {
                const {socket_id} = JSON.parse(message.data ?? '{}');

                try {
                    const {auth} = await apiRequest<{ auth: string }>('/broadcasting/auth',
                        {
                            method: 'POST',
                            token,
                            body: {socket_id, channel_name: channelName},
                        }
                    )
                    send({event: `pusher:subscribe`, data: {channel: channelName, auth}})
                } catch (e) {
                    // 401/403 = token expired or no access: stop for good. Other errors: retry via onclose.
                    if (e instanceof ApiError && (e.status === 401 || e.status === 403)) stopped = true;
                    socket?.close()
                }
                break;
            }
            case 'pusher_internal:subscription_succeeded':
                if (message.channel === channelName) onStatus?.(true);
                break;
            case 'pusher:ping' :
                send({event: `pusher:pong`, data: {}});
                break;
            case event:
                if (message.channel === channelName) onEvent();
                break;
        }
    }


    function connect() {
        socket = new WebSocket(`${SOCKET_URL}/app/${APP_KEY}?protocol=7&client=jars-mobile&version=1.0.0`);
        socket.onmessage = (e) => {
            void handleMessage(JSON.parse(e.data));
        };
        socket.onclose = (e) => {
            onStatus?.(false);

            // 4000-4099 = wrong key or settings: retrying the same way cannot work (protocol doc)
            if (!stopped && (e.code < 4000 || e.code > 4099)) retryTimer = setTimeout(connect, 5000);
        }
    }

    connect();


    return () => {
        stopped = true;
        clearTimeout(retryTimer);
        socket?.close();
    }

}