import {isComplete, isRejectedPhoto} from '@/domains/drafts/completeness';
import {dataLocked, type LockState} from '@/domains/drafts/dependents';
import {waitsForButton} from '@/domains/drafts/sync';
import {type DraftRef, type DraftStep, type FormDraft, hasUnsent} from '@/domains/drafts/types';
import {conversionKey} from '@/domains/material/conversion';
import {MATERIAL_MODULES, type MaterialGroup, type MaterialModule} from '@/domains/material/items';
import {type ExtraField, INPUT_MODULES, type InputModule} from '@/domains/modules/config';
import {PHOTO_MODULES} from '@/domains/photos/slots';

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

/** "jenis_tapping" is a field and a photo of SR: a refused photo is named by the slot that was sent. */
export function stepOf(module: InputModule, key: string): DraftStep {
    const input = INPUT_MODULES[module];
    if ((input.extraFields as ExtraField[]).some((f) => f.key === key)) return 'data';
    if (PHOTO_MODULES[module].slots.some((s) => s.key === key)) return 'photos';
    if (key.startsWith(conversionKey(''))) return 'material';
    const groups: MaterialGroup[] = input.hasMaterial ? MATERIAL_MODULES[module as MaterialModule].groups : [];
    return groups.some((g) => g.items.some((item) => item.key === key)) ? 'material' : 'data';
}

/**
 * Data a reviewer refused, or that is with one: changes go out only with "Kirim perbaikan".
 * waiting: something must still be replaced or filled in. ba-rejected: the customer has to sign
 * again, which only a Super Admin can make possible.
 */
export function repairState(d: FormDraft, lock: LockState): 'none' | 'waiting' | 'ready' | 'ba-rejected' {
    const status = d.base?.moduleStatus;
    if (!waitsForButton(status)) return 'none';
    if (status !== 'rejected') return hasUnsent(d) && !dataLocked(lock) && isComplete(d.module, d) ? 'ready' : 'none';
    const photoRejected = Object.values(d.base?.photos ?? {}).some((p) => isRejectedPhoto(p.status));
    // Replaced already, but not handed in yet.
    const replaced = hasUnsent(d) && Object.values(d.photos).some((p) => p.sendingRevision !== undefined);
    if (!photoRejected && !replaced && dataLocked(lock)) return 'ba-rejected';
    return hasUnsent(d) && isComplete(d.module, d) ? 'ready' : 'waiting';
}

/** The record is gone from the server: the draft as if it was never sent. */
export function startOver({recordId: _id, base: _base, create: _create, problem: _problem, ...d}: FormDraft): FormDraft {
    return {
        ...d, revision: d.revision + 1,
        photos: Object.fromEntries(Object.entries(d.photos)
            .map(([slot, {sendingRevision: _s, ...p}]) => [slot, {...p, uploadedRevision: 0}])),
    };
}
