import {moduleLabel, modulePhotoRequest, moduleSaveRequest, moduleSubmitRequest, type ModuleFields} from '@/domains/modules/api';
import {PHOTO_MODULES} from '@/domains/photos/slots';
import type {InputModule} from '@/domains/modules/config';
import {offlineQueue, RECORD_PLACEHOLDER, sendOnline, sendOrQueue, type NewQueueItem} from '@/lib/offline-queue';

/** A file picked on the Dokumentasi page for one photo slot. */
export type PickedFile = { uri: string, pdfName?: string };

/**
 * What an earlier try already saved, kept by the page between tries: a retry updates the record
 * made before instead of a duplicate, and skips the photos already sent.
 */
export type SaveProgress = { recordId?: string | number, sentSlots: Set<string>, group: string };

export function newSaveProgress(module: InputModule, reff: string, id?: string): SaveProgress {
    return {recordId: id || undefined, sentSlots: new Set(), group: `${module}-${reff}-${Date.now()}`};
}

type SaveInput = {
    module: InputModule,
    reff: string,
    fields: ModuleFields,
    /** Editing a saved record: online only, it must act on the server's current data. */
    editing: boolean,
    /** Editing a record whose header and materials a signed BA locks: only the photos are sent. */
    dataLocked?: boolean,
    files: Record<string, PickedFile>,
    progress: SaveProgress,
    /** Send the drafts for review after saving (Kirim Data); false keeps them as a draft. */
    submit: boolean,
    token: string,
    userId: number,
};

/**
 * Header + materials first (create or update), then each new photo as a draft, then (submit) the
 * drafts go for review. New data: without a connection the rest goes to the offline queue and is
 * sent later in the same order; items of a record made offline wait for its id there
 * (RECORD_PLACEHOLDER, same group). Answers whether the data waits in the outbox.
 */
export async function saveModule(input: SaveInput): Promise<{ offline: boolean }> {
    const {module, reff, fields, editing, dataLocked, files, progress, submit, token, userId} = input;
    const label = moduleLabel(module, reff);
    const send = async <T, >(request: NewQueueItem) => editing
        ? {queued: false as const, data: await sendOnline<T>(token, userId, request)}
        : sendOrQueue<T>(token, userId, request);
    let offline = false;

    // A locked record keeps its saved header and materials (the server would refuse them).
    if (!(editing && dataLocked && progress.recordId !== undefined)) {
        const saved = await send<{ data: { id: number } }>(
            moduleSaveRequest(module, label, fields, progress.recordId, progress.group));
        if (saved.queued) {
            offline = true;
        } else if (progress.recordId === undefined) {
            progress.recordId = saved.data.data.id;
        }
    }

    for (const slot of PHOTO_MODULES[module].slots) {
        const file = files[slot.key];
        if (!file || progress.sentSlots.has(slot.key)) continue;
        const ext = file.pdfName ? 'pdf' : (file.uri.split('.').pop() ?? 'jpg').toLowerCase();
        const request = modulePhotoRequest(module, progress.recordId ?? RECORD_PLACEHOLDER, slot, {
            uri: file.uri,
            name: file.pdfName ?? `${reff}_${slot.key}.${ext}`,
            type: file.pdfName ? 'application/pdf' : `image/${ext === 'jpg' ? 'jpeg' : ext}`,
        }, true, label, progress.group);

        if (offline) {
            await offlineQueue.enqueue(userId, request);
        } else if ((await send(request)).queued) {
            // Connection lost halfway: this photo and the rest wait in the queue.
            offline = true;
        }
        progress.sentSlots.add(slot.key);
    }

    if (submit) {
        const request = moduleSubmitRequest(module, progress.recordId ?? RECORD_PLACEHOLDER, label, progress.group);
        // Queued behind the record and its photos when they wait; otherwise sent now.
        if (offline) await offlineQueue.enqueue(userId, request);
        else offline = (await send(request)).queued;
    }

    return {offline};
}
