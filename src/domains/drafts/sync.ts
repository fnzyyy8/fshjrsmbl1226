import {canSend, filledSlots, isComplete, isRejectedPhoto} from '@/domains/drafts/completeness';
import {mergeDraft, sameValue, snapshotOf} from '@/domains/drafts/merge';
import type {DraftStoreState} from '@/domains/drafts/store';
import {type DraftPhoto, type DraftProblem, type FormDraft, hasUnsent, type ServerSnapshot} from '@/domains/drafts/types';
import {conversionKey} from '@/domains/material/conversion';
import {INPUT_MODULES, type InputModule} from '@/domains/modules/config';
import {fieldsFromFormValues, type ModuleFields} from '@/domains/modules/fields';
import type {ModuleDetail} from '@/domains/modules/types';
import {PHOTO_MODULES, type PhotoSlot} from '@/domains/photos/slots';

/*
 * Sends one draft: create (or compare and update), photos, then read the record again. Every step
 * is written to the phone before the next, so it can stop anywhere and go on later. The calls go
 * through SyncPort (sync-runner.ts), so the rules here are tested without a server.
 */

export type SyncPort = {
    create(module: InputModule, reff: string, fields: ModuleFields, key: string): Promise<number>,
    update(module: InputModule, reff: string, id: number, fields: ModuleFields): Promise<void>,
    detail(module: InputModule, id: number): Promise<ModuleDetail>,
    findRecordId(reff: string, module: InputModule): Promise<number | null>,
    /** Rejects with status 500 when the server says "ok" but stored nothing (no photo_id). */
    uploadPhoto(d: FormDraft, id: number, slot: string): Promise<void>,
    submit(module: InputModule, reff: string, id: number): Promise<void>,
    photoExists(relative: string): boolean,
    newKey(): string,
    now(): string,
};

export type DraftAccess = { get(key: string): FormDraft | undefined, update: DraftStoreState['update'] };

export type SyncOutcome =
    'nothing' | 'sent' | 'incomplete' | 'needs-submit' | 'problem' | 'offline' | 'auth' | 'server';

/** Refused by a reviewer or already with one: changes go out only with "Kirim perbaikan". */
export function waitsForButton(status: string | null | undefined): boolean {
    return status === 'rejected' || status === 'tracer_review' || status === 'cgp_review' || status === 'completed';
}

type RequestError = { status: number, message: string, errors: Record<string, string[]> };

/** An ApiError, recognised by its shape. Anything else is a bug and is thrown on. */
function requestError(e: unknown): RequestError {
    const error = e as Partial<RequestError> | null;
    if (typeof error?.status !== 'number') throw e;
    return {status: error.status, message: error.message ?? 'Terjadi kesalahan.', errors: error.errors ?? {}};
}

function validationProblem(module: InputModule, e: RequestError, slot?: string): DraftProblem {
    const message = Object.values(e.errors)[0]?.[0] ?? e.message;
    if (slot) return {kind: 'validation', message, fields: {[slot]: [message]}};
    // Server names to form names: tanggal_instalasi → tanggal, konversi.kompor → konversi__kompor.
    const fields = Object.fromEntries(Object.entries(e.errors).map(([key, messages]) => [
        key === INPUT_MODULES[module].dateField ? 'tanggal' : key.replace(/^konversi\./, conversionKey('')), messages,
    ]));
    return {kind: 'validation', message, ...(Object.keys(fields).length > 0 ? {fields} : {})};
}

/** The server's record is the new base: our own uploads are part of it. */
function settled(photos: Record<string, DraftPhoto>): Record<string, DraftPhoto> {
    return Object.fromEntries(Object.entries(photos).map(([slot, {sendingRevision: _s, ...p}]) => [slot, p]));
}

export async function syncDraft(key: string, port: SyncPort, drafts: DraftAccess, opts: {
    /** A customer signature for this module still waits on the phone. */
    signaturePending: boolean,
    /** "Kirim perbaikan": also send refused data, then hand it in for review. */
    submit?: boolean,
    /** Look at the server even when nothing changed on the phone. */
    refresh?: boolean,
}): Promise<SyncOutcome> {
    const start = drafts.get(key);
    if (!start) return 'nothing';
    if (start.problem) return 'problem';
    const {module, reff} = start;
    const submit = !!opts.submit || !!start.submitPending;
    const wanted = submit || (!!opts.refresh && start.recordId !== undefined);
    if (!hasUnsent(start) && !wanted) return 'nothing';
    if (!canSend(module, start)) return 'incomplete';
    if (!wanted && waitsForButton(start.base?.moduleStatus)) return 'needs-submit';

    const sending = start.revision;
    /** The photo being sent, to put a refusal at its slot. */
    let slotNow: string | undefined;
    const problem = async (value: DraftProblem): Promise<SyncOutcome> => {
        await drafts.update(key, (d) => ({...d, problem: value}));
        return 'problem';
    };

    try {
        // Kept on the phone: a cut-off repair goes on by itself, without the button.
        if (opts.submit) await drafts.update(key, (d) => ({...d, submitPending: true}));
        await dropLostPhotos(key, port, drafts);

        let created = false;
        if (start.recordId === undefined) {
            const answer = await createRecord(key, port, drafts);
            if (answer !== 'created' && answer !== 'found') return answer.kind === 'gone' ? 'nothing' : problem(answer.problem);
            created = answer === 'created';
        }
        const id = drafts.get(key)?.recordId;
        if (id === undefined) return 'nothing';

        // Compare with the server before anything is overwritten.
        const server = snapshotOf(module, await port.detail(module, id));
        const current = drafts.get(key);
        if (!current) return 'nothing';
        const merged = mergeDraft(current, server, {signaturePending: opts.signaturePending && !created});
        if (merged.kind === 'conflict') {
            return problem({
                kind: 'conflict', message: 'Data di server berbeda dengan data di HP ini.',
                conflicts: merged.conflicts, serverOnly: merged.serverOnly, server,
            });
        }
        await drafts.update(key, (d) => applyMerge(d, merged, server));

        if (waitsForButton(server.moduleStatus) && !submit) {
            const d = drafts.get(key);
            if (d && hasUnsent(d) && (merged.needsPut || unsentSlots(d).length > 0)) return 'needs-submit';
        }

        let sentSomething = false;
        const putting = drafts.get(key);
        if (merged.needsPut && !server.dataLock && putting) {
            const {values} = putting;
            await port.update(module, reff, id, fieldsFromFormValues(module, reff, values));
            await drafts.update(key, (d) => d.base ? {...d, base: {...d.base, values}} : d);
            sentSomething = true;
        }

        for (const slot of unsentSlots(drafts.get(key))) {
            const own = drafts.get(key)?.photos[slot.key];
            if (!own) continue;
            const {revision} = own;
            await drafts.update(key, (d) => patchPhoto(d, slot.key, {sendingRevision: revision}));
            const sendNow = drafts.get(key);
            if (!sendNow) return 'nothing';
            slotNow = slot.key;
            try {
                await port.uploadPhoto(sendNow, id, slot.key);
            } catch (e) {
                // Our earlier photo did arrive and is locked now: that one stays, this copy goes.
                const arrived = current.photos[slot.key]?.sendingRevision !== undefined
                    && !!server.photos[slot.key] && !isRejectedPhoto(server.photos[slot.key].status);
                if (!server.dataLock || !arrived || requestError(e).status !== 422) throw e;
                await drafts.update(key, (d) => {
                    const {[slot.key]: _locked, ...photos} = d.photos;
                    return {...d, photos};
                });
                slotNow = undefined;
                continue;
            }
            slotNow = undefined;
            await drafts.update(key, (d) => photoArrived(d, slot.key, revision));
            sentSomething = true;
        }

        let handedIn = false;
        if (submit) {
            // Nothing left and already with a reviewer: only the last answer was lost.
            const inReview = !sentSomething && waitsForButton(server.moduleStatus) && server.moduleStatus !== 'rejected';
            const now = drafts.get(key);
            if (!inReview && (opts.submit || (now && isComplete(module, now)))) {
                await port.submit(module, reff, id);
                sentSomething = true;
                handedIn = true;
            }
            handedIn ||= inReview;
        }

        // syncedAt tells how old a saved PDF may be: only looking, with nothing new, is no send.
        const news = sentSomething || hasUnsent(start) || !start.base
            || Object.keys({...start.base.values, ...server.values})
                .some((k) => !sameValue(module, k, start.base?.values[k], server.values[k]));
        const after = sentSomething ? snapshotOf(module, await port.detail(module, id)) : server;
        await drafts.update(key, (d) => {
            const {submitPending, ...rest} = d;
            const done: FormDraft = {
                ...rest, ...(submitPending && !handedIn ? {submitPending} : {}), syncedRevision: Math.max(d.syncedRevision, sending), ...(news ? {syncedAt: port.now()} : {}),
            };
            const last = mergeDraft(d, after, {signaturePending: false});
            // Typed here and changed there within this moment: the next run asks about it.
            return last.kind === 'ok' ? applyMerge(done, last, after) : done;
        });
        return 'sent';
    } catch (e) {
        const error = requestError(e);
        if (error.status === 0) return 'offline';
        if (error.status === 401) return 'auth';
        if (error.status === 408 || error.status === 429 || error.status >= 500) return 'server';
        if (error.status === 403) return problem({kind: 'forbidden', message: error.message});
        if (error.status === 404 && drafts.get(key)?.recordId !== undefined) {
            return problem({kind: 'missing', message: 'Data ini sudah dihapus di server.'});
        }
        return problem(validationProblem(module, error, slotNow));
    }
}

/** POST with the key and content of the first try, so a lost answer never makes a second record. */
async function createRecord(key: string, port: SyncPort, drafts: DraftAccess): Promise<
    'created' | 'found' | { kind: 'gone' } | { kind: 'refused', problem: DraftProblem }
> {
    await drafts.update(key, (d) => d.create ? d : {
        ...d, create: {key: port.newKey(), fields: fieldsFromFormValues(d.module, d.reff, d.values), values: d.values},
    });
    const draft = drafts.get(key);
    if (!draft?.create) return {kind: 'gone'};
    const {module, reff, create} = draft;

    const adopt = (recordId: number, base: ServerSnapshot | undefined) => drafts.update(key, (d) => {
        const {create: _done, base: _old, ...rest} = d;
        return {...rest, recordId, ...(base ? {base} : {})};
    });
    const ours: ServerSnapshot = {values: create.values, photos: {}, moduleStatus: 'draft', dataLock: null};

    try {
        await adopt(await port.create(module, reff, create.fields, create.key), ours);
        return 'created';
    } catch (e) {
        const error = requestError(e);
        if (error.status !== 404 && error.status !== 409 && error.status !== 422) throw e;

        const recordId = await port.findRecordId(reff, module);
        if (recordId === null) {
            // The next try has other content, so it needs a new key.
            await drafts.update(key, ({create: _refused, ...rest}) => rest);
            return {kind: 'refused', problem: validationProblem(module, error)};
        }
        // Ours when it holds what we sent; otherwise no base, so every difference is asked about.
        const {values} = snapshotOf(module, await port.detail(module, recordId));
        const same = [...new Set([...Object.keys(values), ...Object.keys(create.values)])]
            .every((k) => sameValue(module, k, values[k], create.values[k]));
        await adopt(recordId, same ? ours : undefined);
        return 'found';
    }
}

/** Photos whose file is gone from the phone: the slot is empty again and the worker is told. */
async function dropLostPhotos(key: string, port: SyncPort, drafts: DraftAccess): Promise<void> {
    await drafts.update(key, (d) => {
        const lost = Object.entries(d.photos)
            .filter(([, p]) => p.uploadedRevision < p.revision && !port.photoExists(p.file)).map(([slot]) => slot);
        if (lost.length === 0) return d;
        const labels = lost.map((slot) => PHOTO_MODULES[d.module].slots.find((s) => s.key === slot)?.label ?? slot);
        return {
            ...d, photos: Object.fromEntries(Object.entries(d.photos).filter(([slot]) => !lost.includes(slot))),
            lostPhotos: [...new Set([...(d.lostPhotos ?? []), ...labels])],
        };
    });
}

/** New photos that belong to the chosen isometric source, in screen order. */
function unsentSlots(d: FormDraft | undefined): PhotoSlot[] {
    if (!d) return [];
    const filled = filledSlots(d.module, d);
    return PHOTO_MODULES[d.module].slots.filter((slot) => {
        const own = d.photos[slot.key];
        return !!own && own.uploadedRevision < own.revision && filled.has(slot.key);
    });
}

/** Uploaded: the slot holds a new draft photo, also when it was rejected before. */
function photoArrived(d: FormDraft, slot: string, revision: number): FormDraft {
    const next = patchPhoto(d, slot, {uploadedRevision: revision});
    if (!next.base) return next;
    const photo = {url: next.base.photos[slot]?.url ?? null, status: 'draft', rejection_reason: null};
    return {...next, base: {...next.base, photos: {...next.base.photos, [slot]: photo}}};
}

function patchPhoto(d: FormDraft, slot: string, patch: Partial<DraftPhoto>): FormDraft {
    const own = d.photos[slot];
    return own ? {...d, photos: {...d.photos, [slot]: {...own, ...patch}}} : d;
}

function applyMerge(
    d: FormDraft, merged: Extract<ReturnType<typeof mergeDraft>, { kind: 'ok' }>, server: ServerSnapshot,
): FormDraft {
    const photos = Object.entries(d.photos).filter(([slot]) => !merged.dropPhotos.includes(slot))
        .map(([slot, p]) => [slot, merged.uploaded.includes(slot) ? {...p, uploadedRevision: p.revision} : p] as const);
    return {...d, values: merged.values, photos: settled(Object.fromEntries(photos)), base: server};
}
