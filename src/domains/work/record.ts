import {isComplete} from '@/domains/drafts/completeness';
import type {DraftRef, FormDraft} from '@/domains/drafts/types';
import {INPUT_MODULES, type InputModule} from '@/domains/modules/config';

/*
 * What one SK / SR / Gas In tab of a customer may show, from everything known about its data: the
 * draft on the phone, the customer and the record on the server.
 */

export type ModuleRecord = {
    recordId?: number,
    /** module_status; null = no record on the server. */
    status: string | null,
    state: 'loading' | 'new' | 'open' | 'needs-online' | 'read-only' | 'blocked',
    /** Why it cannot be opened or changed. */
    reason?: string,
};

export type RecordSources = {
    /** "SK", for the messages. */
    name: string,
    draft: FormDraft | undefined,
    /** The customer, also from the phone; moduleStatus as the server last told it. */
    lookup: { status: string | null, moduleStatus: string | null | undefined } | undefined,
    lookupError?: string,
    /** The module's record in the customer's detail; null = none, undefined = not known. */
    record: { id: number, module_status: string | null } | null | undefined,
    recordError?: string,
    detail: { status: string | null } | undefined,
    detailError?: string,
    online: boolean | null,
    inOldQueue: boolean,
    canEdit: (status: string | null) => boolean,
};

export function moduleRecord(s: RecordSources): ModuleRecord {
    const recordId = s.record?.id ?? s.draft?.recordId;
    const known = s.detail?.status ?? s.record?.module_status ?? s.draft?.base?.moduleStatus ?? null;
    const base = {status: known, ...(recordId !== undefined ? {recordId} : {})};

    const open = (): ModuleRecord => s.canEdit(known) ? {...base, state: 'open'}
        : {...base, state: 'read-only', reason: `Data ${s.name} sudah terkirim dan tidak bisa diubah.`};

    if (s.inOldQueue) {
        return {...base, state: 'read-only', reason: `Menunggu terkirim: data ${s.name} dari versi aplikasi sebelumnya masih di HP.`};
    }
    if (s.draft) return open();
    if (!s.lookup) return {...base, ...(s.lookupError ? {state: 'blocked', reason: s.lookupError} : {state: 'loading'})};
    if (s.online !== false && s.record === undefined && !s.recordError) return {...base, state: 'loading'};

    // Online the record is the truth; the lookup may be older. Offline either one is enough.
    const exists = !!s.record || ((s.record === undefined || s.online === false) && !!s.lookup.moduleStatus);
    if (!exists) {
        if (s.lookup.status === 'batal') {
            return {...base, state: 'blocked', reason: `Pelanggan ini sudah dibatalkan, tidak bisa dibuat ${s.name}.`};
        }
        if (s.lookup.status === 'pending') {
            return {
                ...base, state: 'blocked',
                reason: 'Pelanggan belum divalidasi. Minta Admin / Super Admin memvalidasinya dulu.',
            };
        }
        return {...base, state: 'new'};
    }
    if (s.detail) return open();
    if (s.online === false) return {...base, state: 'needs-online', reason: 'Buka saat online dulu.'};
    const error = s.detailError ?? s.recordError;
    return {...base, ...(error ? {state: 'blocked', reason: error} : {state: 'loading'})};
}

/** The older app version put a form's data in the outbox itself, as "SK 00123 – ...". */
export function waitsInOldQueue(items: { label: string }[], module: InputModule, reff: string): boolean {
    const start = `${INPUT_MODULES[module].title.replace('Tambah ', '')} ${reff} – `;
    return items.some((item) => item.label.startsWith(start));
}

/** The draft, or the saved record in the same shape, so both are shown and checked by the same rules. */
export function viewOf(ref: DraftRef, draft: FormDraft | undefined, seed: Partial<FormDraft>): FormDraft {
    return draft ?? {
        version: 1, lastStep: 'data', values: {}, photos: {}, savedAt: '', ...seed,
        userId: ref.userId, reff: ref.reff, module: ref.module, revision: 0, syncedRevision: 0,
    };
}

/** For groupDocuments(): whether the phone's version of a form can be signed. */
export function phoneState(draft: FormDraft | undefined): 'complete' | 'incomplete' | 'server' {
    if (!draft) return 'server';
    return !draft.problem && isComplete(draft.module, draft) ? 'complete' : 'incomplete';
}

export function nextModule(modules: InputModule[], current: InputModule): InputModule | null {
    return modules[modules.indexOf(current) + 1] ?? null;
}
