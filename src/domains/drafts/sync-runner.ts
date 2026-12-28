import {customerKeys} from '@/domains/customers/queries';
import {fetchCustomer} from '@/domains/customers/api';
import {draftStorage, draftStore} from '@/domains/drafts';
import {removeDraftCustomer} from '@/domains/drafts/customers';
import {blockedByDraft, signaturePending} from '@/domains/drafts/dependents';
import {syncDraft, type SyncOutcome, type SyncPort, waitsForButton} from '@/domains/drafts/sync';
import {draftKey, type FormDraft, hasUnsent} from '@/domains/drafts/types';
import {
    fetchModuleDetail, moduleLabel, modulePhotoRequest, moduleSaveRequest, moduleSubmitRequest,
} from '@/domains/modules/api';
import {PHOTO_MODULES} from '@/domains/photos/slots';
import {isSentStatus} from '@/domains/work/status';
import {reportClientError} from '@/lib/error-report';
import {createItemId, type NewQueueItem, offlineQueue, type QueueItem, sendNow} from '@/lib/offline-queue';
import {queryClient} from '@/lib/query-client';
import {ApiError} from '@/services/api';
import {useAuth} from '@/stores/auth';

/*
 * Runs the draft sync for the whole app, one draft at a time. The screens and OfflineSyncProvider
 * call it; what is sent and when is decided in sync.ts.
 */

function request<T>(req: NewQueueItem, idempotencyKey?: string): Promise<T> {
    const {token, user} = useAuth.getState();
    if (!token || !user) throw new ApiError('Sesi Anda telah berakhir. Silakan login kembali.', 401);
    return sendNow<T>(token, user.id, req, idempotencyKey);
}

/** Name and type of a draft photo, as the server's upload rules want them. */
function uploadFile(d: FormDraft, slot: string) {
    const photo = d.photos[slot];
    const ext = photo.pdfName ? 'pdf' : (photo.file.split('.').pop() ?? 'jpg').toLowerCase();
    return {
        uri: draftStorage.photoUri(photo.file),
        name: photo.pdfName ?? `${d.reff}_${slot}.${ext}`,
        type: photo.pdfName ? 'application/pdf' : `image/${ext === 'jpg' ? 'jpeg' : ext}`,
    };
}

const port: SyncPort = {
    async create(module, reff, fields, key) {
        const res = await request<{ data?: { id?: number } }>(
            moduleSaveRequest(module, moduleLabel(module, reff), fields, undefined, ''), key);
        if (typeof res.data?.id !== 'number') throw new ApiError('Jawaban server tidak lengkap.', 500);
        return res.data.id;
    },
    async update(module, reff, id, fields) {
        await request(moduleSaveRequest(module, moduleLabel(module, reff), fields, id, ''));
    },
    detail: (module, id) => fetchModuleDetail(module, String(id)),
    async findRecordId(reff, module) {
        const customer = await fetchCustomer(reff);
        const record = module === 'sk' ? customer.sk_data : module === 'sr' ? customer.sr_data : customer.gas_in_data;
        return record?.id ?? null;
    },
    async uploadPhoto(d, id, slot) {
        const label = PHOTO_MODULES[d.module].slots.find((s) => s.key === slot)?.label ?? slot;
        const res = await request<{ photo_id?: number | null }>(modulePhotoRequest(
            d.module, id, {key: slot, label}, uploadFile(d, slot), true, moduleLabel(d.module, d.reff), ''));
        // SR / Gas In answer 201 without a photo when the file could not be stored.
        if (!res.photo_id) throw new ApiError('Foto belum tersimpan di server.', 500);
    },
    async submit(module, reff, id) {
        await request(moduleSubmitRequest(module, id, moduleLabel(module, reff), ''));
    },
    photoExists: (path) => draftStorage.photoExists(path),
    newKey: createItemId,
    now: () => new Date().toISOString(),
};

type RunOptions = { key?: string, refresh?: boolean, submit?: boolean };

const listeners = new Set<() => void>();
let running = 0;
let tail: Promise<unknown> = Promise.resolve();

function setRunning(change: 1 | -1) {
    running += change;
    listeners.forEach((l) => l());
}

/** One after another for the whole app: two runs never send the same draft at once. */
function serial<T>(task: () => Promise<T>): Promise<T> {
    setRunning(1);
    // The outbox must be read first: it says which forms have a signature waiting.
    const next = tail.then(() => offlineQueue.ready()).then(task).finally(() => setRunning(-1));
    tail = next.catch(() => undefined);
    return next;
}

function access() {
    const {userId, update} = draftStore.getState();
    // Another account signed in meanwhile: its drafts are not this run's business.
    return {get: (key: string) => draftStore.getState().userId === userId ? draftStore.getState().drafts[key] : undefined, update};
}

/** Drafts compared with the server in the last run: only then their signatures may go (isHeld). */
const checked = new Set<string>();

async function runOne(key: string, opts: RunOptions): Promise<SyncOutcome> {
    checked.delete(key);
    try {
        const signed = signaturePending(offlineQueue.snapshot(), key);
        const outcome = await syncDraft(key, port, access(), {
            // The server's data may have changed since the customer read it.
            signaturePending: signed, submit: opts.submit, refresh: opts.refresh || signed,
        });
        if (outcome === 'sent') checked.add(key);
        return outcome;
    } catch (e) {
        // Not an answer of the server: a bug. The draft stays and is tried again.
        reportClientError('draft-sync', e);
        return 'server';
    }
}

/** The drafts loaded belong to the signed-in account. */
function loadedKeys(): string[] {
    const {drafts, userId} = draftStore.getState();
    return userId !== null && userId === useAuth.getState().user?.id ? Object.keys(drafts) : [];
}

async function refreshLists(): Promise<void> {
    await Promise.all([
        queryClient.invalidateQueries({queryKey: ['modules']}),
        queryClient.invalidateQueries({queryKey: customerKeys.all}),
        queryClient.invalidateQueries({queryKey: ['ba-signatures']}),
    ]);
}

export const draftSync = {
    /** Every draft that may go out, or only `key`. Answers per draft. */
    run(opts: RunOptions = {}): Promise<SyncOutcome[]> {
        return serial(async () => {
            const keys = loadedKeys().filter((key) => !opts.key || key === opts.key);
            if (!opts.key) checked.clear();
            const outcomes: SyncOutcome[] = [];
            for (const key of keys) {
                const outcome = await runOne(key, opts);
                outcomes.push(outcome);
                if (outcome === 'offline' || outcome === 'auth') break;
            }
            if (outcomes.includes('sent')) void refreshLists();
            return outcomes;
        });
    },

    /**
     * Looks at the server for the drafts that are fully sent and removes the ones already with the
     * tracer: nothing of them is only on the phone any more.
     */
    prune(): Promise<void> {
        return serial(async () => {
            let removed = false;
            for (const key of loadedKeys()) {
                const draft = draftStore.getState().drafts[key];
                // Changes that wait for the button are looked at too: a reviewer may be done with the record.
                if (!draft?.recordId || draft.problem || (hasUnsent(draft) && !waitsForButton(draft.base?.moduleStatus))) continue;
                const outcome = await runOne(key, {refresh: true});
                if (outcome === 'offline' || outcome === 'auth') break;

                const now = draftStore.getState().drafts[key];
                if (now && !now.problem && !hasUnsent(now) && isSentStatus(now.base?.moduleStatus)
                    && !signaturePending(offlineQueue.snapshot(), key)) {
                    await removeDraft(key);
                    removed = true;
                }
            }
            // The screens now show the server's own record.
            if (removed) void refreshLists();
        });
    },

    subscribe(listener: () => void): () => void {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },

    isRunning: (): boolean => running > 0,
};

/** For offlineQueue.flush(): a signature waits for its draft, and for the drafts to be read. */
export function isHeld(item: QueueItem): boolean {
    const {userId, drafts} = draftStore.getState();
    return userId === item.userId ? blockedByDraft(item, drafts, checked) : !!item.dependsOn;
}

/** Removes a draft from the phone, and the customer's short data with the last one. */
export async function removeDraft(key: string): Promise<void> {
    const draft = draftStore.getState().drafts[key];
    if (!draft) return;
    await draftStore.getState().remove(key);
    const left = Object.values(draftStore.getState().drafts).some((d) => d.reff === draft.reff && draftKey(d) !== key);
    if (!left) await removeDraftCustomer(draft.userId, draft.reff).catch(() => undefined);
}
