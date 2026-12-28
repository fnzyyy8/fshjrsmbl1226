import {canSend, isRejectedPhoto} from '@/domains/drafts/completeness';
import {waitsForButton} from '@/domains/drafts/sync';
import {draftKey, type FormDraft, hasUnsent} from '@/domains/drafts/types';
import type {QueueItem} from '@/lib/offline-queue';

/*
 * How drafts and the customer signatures in the outbox hold each other: a signature waits until the
 * data the customer read is on the server, and a signed form stays as it was signed.
 */

type Signature = Pick<QueueItem, 'dependsOn' | 'status'>;

/** The outbox leaves this item alone until its draft is sent. */
export function blockedByDraft(item: Pick<QueueItem, 'dependsOn'>, drafts: Record<string, FormDraft>): boolean {
    const draft = item.dependsOn ? drafts[item.dependsOn] : undefined;
    return !!draft && hasUnsent(draft);
}

/** A customer signature for this draft is still on the phone (also one the server refused). */
export function signaturePending(items: Signature[], key: string): boolean {
    return items.some((item) => item.dependsOn === key);
}

/** The sync may send this draft without asking the worker anything. */
export function readyToSend(d: FormDraft): boolean {
    return hasUnsent(d) && !d.problem && !waitsForButton(d.base?.moduleStatus) && canSend(d.module, d);
}

/**
 * The customer signed on the phone, but the data cannot go out as it is. The worker may then remove
 * the unsent signature to correct it: a Super Admin cannot see a signature that never arrived.
 */
export function needsUnlock(d: FormDraft, items: Signature[]): boolean {
    const stuck = d.problem?.kind === 'validation' || (d.lostPhotos ?? []).length > 0;
    return stuck && signaturePending(items, draftKey(d));
}

export type LockState = {
    /** The customer signed a BA of this module, by the server. */
    signed: boolean,
    /** Signed, still on the phone. */
    signatureWaiting: boolean,
    /** The server's own lock message. */
    dataLock: string | null,
};

export function dataLocked(l: LockState): boolean {
    return l.signed || l.signatureWaiting || !!l.dataLock;
}

/** After a signature only a photo the tracer or CGP rejected may be replaced. */
export function photoLocked(l: LockState, serverPhotoStatus: string | null | undefined): boolean {
    return dataLocked(l) && !isRejectedPhoto(serverPhotoStatus);
}
