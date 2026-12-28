import type {InputModule} from '@/domains/modules/config';
import type {FormValues, ModuleFields} from '@/domains/modules/fields';

/*
 * A form kept on the phone: one per account + customer + module. It is what the form shows, also
 * while offline; the sync (drafts/sync.ts) sends it once the required fields are there.
 */

export type DraftStep = 'data' | 'material' | 'photos';

export type DraftRef = { userId: number, reff: string, module: InputModule };

export type DraftPhoto = {
    /** Path inside the draft folder: the app's own folder may move between versions. */
    file: string,
    pdfName?: string,
    takenAt?: string,
    revision: number,
    /** The revision the server has; 0 = never uploaded. */
    uploadedRevision: number,
    /**
     * Revision of our last upload to this slot, set before it starts and cleared with the next base:
     * a photo that changed on the server meanwhile is ours. A replacement keeps it.
     */
    sendingRevision?: number,
};

/** The record on the server when phone and server were last the same. */
export type ServerSnapshot = {
    values: FormValues,
    photos: Record<string, { url: string | null, status: string | null, rejection_reason?: string | null }>,
    moduleStatus: string | null,
    dataLock: string | null,
};

export type Conflict = { kind: 'value' | 'photo', key: string, label: string, local: string, server: string };

export type DraftProblem = {
    kind: 'validation' | 'conflict' | 'missing' | 'forbidden',
    message: string,
    fields?: Record<string, string[]>,
    conflicts?: Conflict[],
    server?: ServerSnapshot,
    /** The data is locked on the server: only the server's version can be chosen. */
    serverOnly?: boolean,
};

export type FormDraft = DraftRef & {
    version: 1,
    lastStep: DraftStep,
    /** Text exactly as typed. Never the customer's name, phone or address (drafts/customers.ts). */
    values: FormValues,
    photos: Record<string, DraftPhoto>,
    /** Goes up with every change; syncedRevision is the last one the server has. */
    revision: number,
    syncedRevision: number,
    savedAt: string,
    syncedAt?: string,
    recordId?: number,
    /** A creation without an answer yet: repeated with the same key and content. */
    create?: { key: string, fields: ModuleFields, values: FormValues },
    base?: ServerSnapshot,
    problem?: DraftProblem,
    /** "Kirim perbaikan" was pressed but has not reached the server yet: the sync finishes it. */
    submitPending?: true,
    /** Labels of slots whose file was gone from the phone; shown until the slot is filled again. */
    lostPhotos?: string[],
};

export function draftKey(ref: DraftRef): string {
    return `${ref.userId}:${ref.reff}:${ref.module}`;
}

export function hasUnsent(d: FormDraft): boolean {
    return d.revision > d.syncedRevision;
}
