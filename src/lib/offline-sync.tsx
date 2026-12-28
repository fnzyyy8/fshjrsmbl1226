import * as Network from 'expo-network';
import { router } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { useDraftStore, draftStore } from '@/domains/drafts';
import { readyToSend } from '@/domains/drafts/dependents';
import { draftSync, isHeld } from '@/domains/drafts/sync-runner';
import { type FormDraft, hasUnsent } from '@/domains/drafts/types';
import { loadBaTemplateStatus, syncBaTemplates } from '@/domains/ba-templates/storage';
import { notify } from '@/lib/dialog';
import { useAuth } from '@/stores/auth';
import { offlineQueue, type QueueItem } from '@/lib/offline-queue';
import { queryClient } from '@/lib/query-client';

/** While items are waiting, retry this often even without a network change event. */
const RETRY_MS = 30_000;

/** Send a form draft this long after its last change, so not every keystroke goes out. */
const DRAFT_DELAY_MS = 5_000;

type OfflineSyncState = {
  /** null until the first network check. */
  isOnline: boolean | null;
  syncing: boolean;
  /** The signed-in user's items. */
  items: QueueItem[];
  /** Outbox items and form drafts that are ready to go out. */
  pendingCount: number;
  failedCount: number;
  /** Form drafts with changes the server does not have, also incomplete ones. */
  unsentDrafts: number;
  syncNow: () => Promise<void>;
  retry: (id: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
};

const OfflineSyncContext = createContext<OfflineSyncState | null>(null);

function isReachable(s: Network.NetworkState): boolean {
  // isInternetReachable is null while Android is still checking: treat as online.
  return !!s.isConnected && s.isInternetReachable !== false;
}

/**
 * Connection state for pages of the root stack, which sit outside <OfflineSyncProvider>.
 * null until the first check.
 */
export function useIsOnline(): boolean | null {
  const state = Network.useNetworkState();
  return state.isConnected === undefined ? null : isReachable(state);
}

/**
 * Edit and delete act on the current server data, so they are never queued.
 * Call before starting one: false (after telling the user) when the phone has no connection.
 */
export async function ensureOnline(action: string): Promise<boolean> {
  try {
    if (isReachable(await Network.getNetworkStateAsync())) return true;
  } catch {
    return true; // Unknown: let the request itself fail with its own message.
  }
  await notify('Butuh koneksi', `${action} hanya bisa dilakukan saat online.`);
  return false;
}

const count = (drafts: Record<string, FormDraft>, test: (d: FormDraft) => boolean) =>
  Object.values(drafts).filter(test).length;

/** Sends the form drafts and the offline outbox whenever the connection comes back. Mount inside the signed-in area. */
export function OfflineSyncProvider({ children }: { children: ReactNode }) {
  const { token, user } = useAuth();
  const userId = user?.id ?? null;

  const all = useSyncExternalStore(offlineQueue.subscribe, offlineQueue.snapshot, offlineQueue.snapshot);
  const queueSyncing = useSyncExternalStore(offlineQueue.subscribe, offlineQueue.isSyncing, offlineQueue.isSyncing);
  const draftsSyncing = useSyncExternalStore(draftSync.subscribe, draftSync.isRunning, draftSync.isRunning);
  const syncing = queueSyncing || draftsSyncing;
  const items = useMemo(() => all.filter((i) => i.userId === userId), [all, userId]);
  const draftsLoaded = useDraftStore((s) => s.userId === userId);
  const readyDrafts = useDraftStore((s) => (s.userId === userId ? count(s.drafts, readyToSend) : 0));
  const unsentDrafts = useDraftStore((s) => (s.userId === userId ? count(s.drafts, hasUnsent) : 0));
  const pendingItems = items.filter((i) => i.status === 'pending').length;
  const failedCount = items.length - pendingItems;
  const pendingCount = pendingItems + readyDrafts;

  const [isOnline, setIsOnline] = useState<boolean | null>(null);

  const syncNow = useCallback(async () => {
    if (!token || userId === null) return;
    // Data first, then the signatures on it.
    const drafts = await draftSync.run();
    const result = await offlineQueue.flush(() => useAuth.getState().token, userId, isHeld);
    // Data reached the server: reload cached lists (projects, customers, ...).
    if (result.sent > 0) await queryClient.invalidateQueries();
    // The last signature hands the record in: its draft is no longer needed here.
    if (result.sent > 0 || drafts.includes('sent')) await draftSync.prune();
    // The server refused something saved offline: open "Gagal Kirim" so it gets fixed.
    if (result.failed > 0) {
      router.push('/sync-failed');
      await notify('Gagal kirim', `${result.failed} data dari HP ditolak server. Perbaiki penyebabnya lalu kirim ulang.`);
    }
  }, [token, userId]);

  // Track the connection; send as soon as it comes back.
  useEffect(() => {
    let active = true;
    Network.getNetworkStateAsync()
      .then((s) => active && setIsOnline(isReachable(s)))
      .catch(() => {});
    const sub = Network.addNetworkStateListener((s) => setIsOnline(isReachable(s)));
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (isOnline && pendingItems > 0) syncNow();
  }, [isOnline, pendingItems, syncNow]);

  // Back online or just started: drafts go out, and what happened to the sent ones is read.
  useEffect(() => {
    if (isOnline && draftsLoaded) syncNow().then(() => draftSync.prune());
  }, [isOnline, draftsLoaded, syncNow]);

  // While the worker types: once, a moment after the last change.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = draftStore.subscribe((now, before) => {
      const changed = Object.entries(now.drafts).some(([key, d]) => d.revision > (before.drafts[key]?.revision ?? 0));
      if (!changed || now.userId !== before.userId) return;
      clearTimeout(timer);
      timer = setTimeout(syncNow, DRAFT_DELAY_MS);
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [syncNow]);

  // BA templates for the offline preview: what is on the phone, then the server's latest when online.
  useEffect(() => {
    if (userId === null) return;
    loadBaTemplateStatus(userId).catch(() => {});
    if (isOnline && token) syncBaTemplates(token, userId).catch(() => {});
  }, [isOnline, token, userId]);

  // Network events can be missed (server down but Wi-Fi up): retry on a timer and on foreground.
  useEffect(() => {
    if (pendingCount === 0) return;
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') syncNow();
    }, RETRY_MS);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') syncNow();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [pendingCount, syncNow]);

  const value = useMemo<OfflineSyncState>(
    () => ({
      isOnline,
      syncing,
      items,
      pendingCount,
      failedCount,
      unsentDrafts,
      syncNow,
      retry: offlineQueue.retry,
      remove: offlineQueue.remove,
    }),
    [isOnline, syncing, items, pendingCount, failedCount, unsentDrafts, syncNow],
  );

  return <OfflineSyncContext.Provider value={value}>{children}</OfflineSyncContext.Provider>;
}

export function useOfflineSync(): OfflineSyncState {
  const ctx = useContext(OfflineSyncContext);
  if (!ctx) throw new Error('useOfflineSync must be used inside <OfflineSyncProvider>');
  return ctx;
}
