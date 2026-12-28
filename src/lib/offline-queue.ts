import { Directory, File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { ApiError, apiRequest } from '@/services/api';

/**
 * Offline outbox: requests (form fields + photos) saved on the device while there
 * is no connection, sent in order as soon as the server can be reached again.
 *
 * - Stored in the app's private folder (no storage permission needed); survives app restarts.
 * - Photos are copied into that folder, so deleting them from the gallery does not lose them.
 * - Each item belongs to the user who made it and is only sent with that user's token.
 * - Items are sent oldest first and sending stops at the first network/server error,
 *   so a customer is always created before the SK that depends on it.
 * - A request the server rejects (validation, duplicate) is kept as "failed" for the
 *   user to retry or delete; it does not block the rest of the queue.
 * - Chained items: a record made offline (e.g. a new SK) and its photos share a `group`.
 *   The photos' path holds RECORD_PLACEHOLDER until the record's item is sent; its answer's
 *   `data.id` then fills it in. Until then they wait, and deleting the record's item deletes them.
 * - A BA signature may depend on a form draft (`dependsOn`, domains/drafts): it is skipped until that
 *   draft is sent; the rest of the queue goes on.
 */

/** Stands for the id of the group's record in a chained item's path, e.g. "/sk/{record}/photos". */
export const RECORD_PLACEHOLDER = '{record}';

export type QueuedFile = {
  /** Form field name, e.g. "file" or "photos[pneumatic_start]". */
  field: string;
  uri: string;
  name: string;
  type: string;
};

export type QueueItem = {
  id: string;
  userId: number;
  /** Shown to the user, e.g. "SK 900005 – foto pneumatic start". */
  label: string;
  method: 'POST' | 'PUT' | 'DELETE';
  /** API path under /api/v1, e.g. "/sk". */
  path: string;
  fields: Record<string, string>;
  files: QueuedFile[];
  createdAt: string;
  attempts: number;
  status: 'pending' | 'failed';
  lastError: string | null;
  /** Items of one submission (see "Chained items" above). */
  group?: string;
  /** This item creates the group's record: its answer's data.id fills RECORD_PLACEHOLDER. */
  providesRecord?: boolean;
  /** Server's validation messages by field (422) when it failed: shown on the fix page. */
  fieldErrors?: Record<string, string[]>;
  /** draftKey() of the form draft that must reach the server first. */
  dependsOn?: string;
};

export type NewQueueItem = Pick<QueueItem, 'label' | 'method' | 'path' | 'fields' | 'files' | 'group' | 'providesRecord' | 'dependsOn'>;

/** Still waiting for its group's record to be created. */
export function isWaiting(item: QueueItem): boolean {
  return item.path.includes(RECORD_PLACEHOLDER);
}

export type SyncResult = { sent: number; failed: number; stoppedBy: 'offline' | 'auth' | 'rate_limit' | 'server' | null };

export function createItemId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

// ---------- Persistence ----------

const isWeb = Platform.OS === 'web';
const WEB_KEY = 'jars.offline.queue';

function queueDir(): Directory {
  const dir = new Directory(Paths.document, 'offline-queue');
  dir.create({ idempotent: true, intermediates: true });
  return dir;
}

async function readItems(): Promise<QueueItem[]> {
  try {
    if (isWeb) return JSON.parse(globalThis.localStorage?.getItem(WEB_KEY) ?? '[]');
    const index = new File(queueDir(), 'queue.json');
    return index.exists ? JSON.parse(await index.text()) : [];
  } catch {
    return [];
  }
}

async function writeItems(next: QueueItem[]): Promise<void> {
  if (isWeb) {
    globalThis.localStorage?.setItem(WEB_KEY, JSON.stringify(next));
    return;
  }
  const index = new File(queueDir(), 'queue.json');
  if (!index.exists) index.create();
  await index.write(JSON.stringify(next));
}

function deleteFiles(item: QueueItem): void {
  if (isWeb) return;
  for (const f of item.files) {
    try {
      const file = new File(f.uri);
      if (file.exists) file.delete();
    } catch {
      // Already gone.
    }
  }
}

// ---------- In-memory state + subscribers (for React) ----------

let items: QueueItem[] = [];
let loaded: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function ensureLoaded(): Promise<void> {
  loaded ??= readItems().then((saved) => {
    items = saved;
    emit();
  });
  return loaded;
}

async function save(next: QueueItem[]) {
  items = next;
  emit();
  await writeItems(next);
}

export const offlineQueue = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    ensureLoaded();
    return () => listeners.delete(listener);
  },

  /** Resolves once the items saved on the phone are read. */
  ready: ensureLoaded,

  /** Current items (stable reference until the queue changes). */
  snapshot(): QueueItem[] {
    return items;
  },

  /** True while the outbox is being sent. */
  isSyncing(): boolean {
    return flushing !== null;
  },

  /** Save a request to send later. Photos are copied into the app's private folder. */
  async enqueue(userId: number, req: NewQueueItem, existingId?: string): Promise<QueueItem> {
    await ensureLoaded();
    const id = existingId ?? createItemId();

    const files: QueuedFile[] = [];
    for (const [i, f] of req.files.entries()) {
      if (isWeb) {
        files.push(f);
        continue;
      }
      const ext = f.name.includes('.') ? f.name.split('.').pop() : 'jpg';
      const copy = new File(queueDir(), `${id}-${i}.${ext}`);
      const source = new File(f.uri);
      // A clear message instead of the native "FileSystemFile.copy has been rejected".
      if (!source.exists) throw new Error(`File ${f.name} tidak ditemukan di HP. Ambil ulang fotonya.`);
      await source.copy(copy);
      files.push({ ...f, uri: copy.uri });
    }

    const item: QueueItem = {
      ...req,
      id,
      userId,
      files,
      createdAt: new Date().toISOString(),
      attempts: 0,
      status: 'pending',
      lastError: null,
    };
    await save([...items, item]);
    return item;
  },

  async remove(id: string): Promise<void> {
    await ensureLoaded();
    const item = items.find((i) => i.id === id);
    // Removing the record's item also removes the items waiting for its id: they cannot be sent.
    const gone = items.filter(
      (i) => i.id === id || (item?.providesRecord && i.group === item.group && isWaiting(i)),
    );
    gone.forEach(deleteFiles);
    await save(items.filter((i) => !gone.includes(i)));
  },

  /** Removes the unsent signatures of a form draft; answers how many. */
  async removeDependents(key: string): Promise<number> {
    await ensureLoaded();
    const gone = items.filter((i) => i.dependsOn === key);
    gone.forEach(deleteFiles);
    if (gone.length > 0) await save(items.filter((i) => i.dependsOn !== key));
    return gone.length;
  },

  /** Put a failed item back in line. */
  async retry(id: string): Promise<void> {
    await ensureLoaded();
    await save(
      items.map((i) => (i.id === id ? { ...i, status: 'pending', lastError: null, fieldErrors: undefined } : i)),
    );
  },

  /** Fixed on the "gagal kirim" page: new field values, then back in line. */
  async update(id: string, fields: Record<string, string>): Promise<void> {
    await ensureLoaded();
    await save(
      items.map((i) =>
        i.id === id ? { ...i, fields, status: 'pending', lastError: null, fieldErrors: undefined } : i,
      ),
    );
  },

  flush,
};

// ---------- Sending ----------

function toBody(item: QueueItem): FormData | Record<string, string> | undefined {
  if (item.method === 'DELETE') return undefined;
  // Keys like "regions[0][provinsi]" only become arrays in Laravel when sent as form data, not JSON.
  const hasArrayKeys = Object.keys(item.fields).some((k) => k.includes('['));
  if (item.files.length === 0 && !hasArrayKeys) return item.fields;

  const form = new FormData();
  for (const [k, v] of Object.entries(item.fields)) form.append(k, v);
  for (const f of item.files) {
    // React Native's FormData takes a { uri, name, type } object for files.
    form.append(f.field, { uri: f.uri, name: f.name, type: f.type } as unknown as Blob);
  }
  // PHP only reads form data on POST: a PUT goes as POST + _method=PUT (Laravel method spoofing).
  if (item.method === 'PUT') form.append('_method', 'PUT');
  return form;
}

/** Sends the item; a PUT with form data goes as POST (see toBody). */
function send<T>(item: QueueItem, token: string): Promise<T> {
  const body = toBody(item);
  const spoofed = item.method === 'PUT' && body instanceof FormData;
  const headers = item.method === 'POST' ? { 'Idempotency-Key': item.id } : undefined;
  return apiRequest<T>(item.path, { method: spoofed ? 'POST' : item.method, token, body, headers });
}

type TokenSource = string | (() => string | null);

let flushing: Promise<SyncResult> | null = null;

type IsBlocked = (item: QueueItem) => boolean;

/** Send the user's pending items, oldest first. Safe to call often: runs one at a time. */
function flush(token: TokenSource, userId: number, isBlocked: IsBlocked = (i) => !!i.dependsOn): Promise<SyncResult> {
  if (!flushing) {
    flushing = run(token, userId, isBlocked).finally(() => {
      flushing = null;
      emit();
    });
    emit();
  }
  return flushing;
}

async function run(tokenSource: TokenSource, userId: number, isBlocked: IsBlocked): Promise<SyncResult> {
  await ensureLoaded();
  const result: SyncResult = { sent: 0, failed: 0, stoppedBy: null };

  const ids = items.filter((i) => i.userId === userId && i.status === 'pending').map((i) => i.id);
  for (const id of ids) {
    // Re-read: an earlier item of the same group may have filled in this one's path.
    const item = items.find((i) => i.id === id);
    if (!item || item.status !== 'pending' || isWaiting(item) || isBlocked(item)) continue;
    const token = typeof tokenSource === 'function' ? tokenSource() : tokenSource;
    if (!token) return { ...result, stoppedBy: 'auth' };

    try {
      const answer = await send<{ data?: { id?: number } }>(item, token);
      deleteFiles(item);
      const recordId = item.providesRecord ? answer?.data?.id : undefined;
      await save(
        items
          .filter((i) => i.id !== item.id)
          .map((i) =>
            recordId !== undefined && i.group === item.group && isWaiting(i)
              ? { ...i, path: i.path.replace(RECORD_PLACEHOLDER, String(recordId)) }
              : i,
          ),
      );
      result.sent++;
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      const message = e instanceof Error ? e.message : 'Gagal mengirim.';

      if (status === 0) return { ...result, stoppedBy: 'offline' };

      // Deleting something that is already gone (e.g. deleted on the web meanwhile) is done.
      if (status === 404 && item.method === 'DELETE') {
        deleteFiles(item);
        await save(items.filter((i) => i.id !== item.id));
        result.sent++;
        continue;
      }
      // Sent again after its answer was lost: the BA is signed, only an admin may sign over it.
      if (status === 403 && (await isSignedOnServer(item))) {
        await save(items.filter((i) => i.id !== item.id));
        result.sent++;
        continue;
      }
      if (status === 401 || status === 403) return { ...result, stoppedBy: 'auth' };
      if (status === 429) return { ...result, stoppedBy: 'rate_limit' };

      const isServerError = status >= 500;
      await save(
        items.map((i) =>
          i.id === item.id
            ? {
                ...i,
                attempts: i.attempts + 1,
                lastError: message,
                fieldErrors: e instanceof ApiError && Object.keys(e.errors).length > 0 ? e.errors : undefined,
                status: isServerError ? 'pending' : 'failed',
              }
            : i,
        ),
      );
      if (isServerError) return { ...result, stoppedBy: 'server' };
      result.failed++;
    }
  }

  return result;
}

/** A signature item whose BA the server already shows as signed. */
async function isSignedOnServer(item: QueueItem): Promise<boolean> {
  const match = /^(\/signatures\/[^/]+)\/([^/]+)$/.exec(item.path);
  if (!match || item.method !== 'POST') return false;
  try {
    const res = await apiRequest<{ signatures: Record<string, { signed: boolean }> }>(match[1]);
    return !!res.signatures[match[2]]?.signed;
  } catch {
    return false;
  }
}

/**
 * Send now, never queue, with the error as it is. The same key repeats a request whose answer was
 * lost without doing it twice (the server keeps its answer for a day).
 */
export function sendNow<T>(token: string, userId: number, req: NewQueueItem, idempotencyKey?: string): Promise<T> {
  return send<T>({
    ...req, id: idempotencyKey ?? createItemId(), userId, createdAt: '', attempts: 0, status: 'pending', lastError: null,
  }, token);
}

/**
 * Send now when possible, otherwise keep it in the outbox.
 * Returns the server response, or { queued: true } when it was saved for later.
 */
export async function sendOrQueue<T>(
  token: string,
  userId: number,
  req: NewQueueItem,
): Promise<{ queued: false; data: T } | { queued: true; item: QueueItem }> {
  const id = createItemId();
  const probe: QueueItem = {
    ...req,
    id,
    userId,
    createdAt: '',
    attempts: 0,
    status: 'pending',
    lastError: null,
  };
  try {
    const data = await send<T>(probe, token);
    return { queued: false, data };
  } catch (e) {
    // Only a missing connection goes to the outbox; validation errors go back to the form.
    if (e instanceof ApiError && e.status === 0) {
      return { queued: true, item: await offlineQueue.enqueue(userId, req, id) };
    }
    throw e;
  }
}

/**
 * Send now and never queue: for edit and delete, which must act on the server's current data.
 * No connection throws an ApiError (status 0) with a message saying so.
 */
export async function sendOnline<T>(token: string, userId: number, req: NewQueueItem): Promise<T> {
  const probe: QueueItem = {
    ...req,
    id: createItemId(),
    userId,
    createdAt: '',
    attempts: 0,
    status: 'pending',
    lastError: null,
  };
  try {
    return await send<T>(probe, token);
  } catch (e) {
    if (e instanceof ApiError && e.status === 0) {
      throw new ApiError('Tidak ada koneksi. Edit dan hapus hanya bisa dilakukan saat online.', 0);
    }
    throw e;
  }
}

/** The queue for React, outside <OfflineSyncProvider> too (pages of the root stack). */
export function useQueueItems(): QueueItem[] {
  return useSyncExternalStore(offlineQueue.subscribe, offlineQueue.snapshot, offlineQueue.snapshot);
}
