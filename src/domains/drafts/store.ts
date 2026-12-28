import {createStore, type StoreApi} from 'zustand/vanilla';

import type {DraftStorage} from '@/domains/drafts/storage';
import {type DraftRef, type DraftStep, draftKey, type FormDraft} from '@/domains/drafts/types';
import type {FormValues} from '@/domains/modules/fields';
import {PHOTO_MODULES} from '@/domains/photos/slots';

/*
 * The account's drafts in memory, for the screens and the sync. Every change shows at once and is
 * then written to the phone; "Tersimpan" is only shown after that write. No Expo import here
 * (drafts/index.ts connects the real files), so it runs in the unit tests.
 */

export type SaveState = 'saved' | 'saving' | 'failed';

export type DraftStoreState = {
    drafts: Record<string, FormDraft>,
    saveState: Record<string, SaveState>,
    /** Files that could not be read when the drafts were loaded. */
    broken: string[],
    /** The account the drafts belong to; null until loaded. */
    userId: number | null,
    load(userId: number): Promise<void>,
    /** `seed` fills a draft that does not exist yet: today's date, or the server's values and base. */
    patchValues(ref: DraftRef, patch: FormValues, seed?: Partial<FormDraft>): Promise<void>,
    /** Rejects when the file cannot be copied. */
    putPhoto(
        ref: DraftRef, slot: string, file: { uri: string, pdfName?: string, takenAt?: string }, seed?: Partial<FormDraft>,
    ): Promise<void>,
    clearPhoto(ref: DraftRef, slot: string): Promise<void>,
    /** Never makes a new draft. */
    setStep(ref: DraftRef, step: DraftStep): Promise<void>,
    /** For the sync and the problem cards; nothing happens when the draft is gone. */
    update(key: string, change: (d: FormDraft) => FormDraft): Promise<void>,
    retrySave(key: string): Promise<void>,
    remove(key: string): Promise<void>,
};

function newDraft(ref: DraftRef, seed: Partial<FormDraft> = {}): FormDraft {
    return {
        version: 1, lastStep: 'data', values: {}, photos: {}, savedAt: '', ...seed,
        userId: ref.userId, reff: ref.reff, module: ref.module, revision: 0, syncedRevision: 0,
    };
}

/** A change made by the worker: new revision, and refused data gets another try. */
function changed(d: FormDraft): FormDraft {
    const {problem, ...rest} = d;
    return {
        ...rest, ...(problem && problem.kind !== 'validation' ? {problem} : {}),
        revision: d.revision + 1, savedAt: new Date().toISOString(),
    };
}

export function createDraftStore(storage: DraftStorage): StoreApi<DraftStoreState> {
    /** Newest write per draft: an older one that ends later says nothing about it. */
    const writes = new Map<string, number>();

    return createStore<DraftStoreState>()((set, get) => {
        async function persist(draft: FormDraft): Promise<void> {
            const key = draftKey(draft);
            const id = (writes.get(key) ?? 0) + 1;
            writes.set(key, id);
            set((s) => ({
                drafts: {...s.drafts, [key]: draft}, saveState: {...s.saveState, [key]: 'saving'},
            }));
            let result: SaveState = 'saved';
            try {
                await storage.save(draft);
            } catch {
                result = 'failed';
            }
            if (writes.get(key) === id && get().drafts[key]) {
                set((s) => ({saveState: {...s.saveState, [key]: result}}));
            }
        }

        return {
            drafts: {}, saveState: {}, broken: [], userId: null,

            async load(userId) {
                const {drafts, broken} = await storage.loadAll(userId);
                set({
                    userId, broken,
                    drafts: Object.fromEntries(drafts.map((d) => [draftKey(d), d])),
                    saveState: Object.fromEntries(drafts.map((d) => [draftKey(d), 'saved' as const])),
                });
            },

            async patchValues(ref, patch, seed) {
                const draft = get().drafts[draftKey(ref)] ?? newDraft(ref, seed);
                const same = Object.entries(patch).every(([key, value]) => value === (draft.values[key] ?? ''));
                if (same) return;
                // Half-typed data must not be handed in by itself: "Kirim perbaikan" is pressed again.
                const {submitPending: _again, ...rest} = draft;
                await persist(changed({...rest, values: {...draft.values, ...patch}}));
            },

            async putPhoto(ref, slot, file, seed) {
                const key = draftKey(ref);
                const before = get().drafts[key] ?? newDraft(ref, seed);
                const path = await storage.addPhoto(ref, slot, before.revision + 1, file.uri);

                // Read again: the worker may have typed while the file was copied.
                const draft = changed(get().drafts[key] ?? newDraft(ref, seed));
                const label = PHOTO_MODULES[ref.module].slots.find((s) => s.key === slot)?.label;
                const {lostPhotos, ...rest} = draft;
                const stillLost = lostPhotos?.filter((l) => l !== label) ?? [];
                await persist({
                    ...rest, ...(stillLost.length > 0 ? {lostPhotos: stillLost} : {}),
                    photos: {
                        ...draft.photos,
                        [slot]: {
                            file: path, revision: draft.revision, uploadedRevision: 0,
                            ...(file.pdfName ? {pdfName: file.pdfName} : {}),
                            ...(file.takenAt ? {takenAt: file.takenAt} : {}),
                            ...(draft.photos[slot]?.sendingRevision ? {sendingRevision: draft.photos[slot].sendingRevision} : {}),
                        },
                    },
                });
            },

            async clearPhoto(ref, slot) {
                const draft = get().drafts[draftKey(ref)];
                if (!draft?.photos[slot]) return;
                const {[slot]: _gone, ...photos} = draft.photos;
                await persist(changed({...draft, photos}));
            },

            async setStep(ref, step) {
                const draft = get().drafts[draftKey(ref)];
                if (draft && draft.lastStep !== step) await persist({...draft, lastStep: step});
            },

            async update(key, change) {
                const draft = get().drafts[key];
                if (!draft) return;
                const next = change(draft);
                if (next !== draft) await persist(next);
            },

            async retrySave(key) {
                const draft = get().drafts[key];
                if (draft) await persist(draft);
            },

            async remove(key) {
                const draft = get().drafts[key];
                if (!draft) return;
                set((s) => {
                    const {[key]: _draft, ...drafts} = s.drafts;
                    const {[key]: _state, ...saveState} = s.saveState;
                    return {drafts, saveState};
                });
                await storage.remove(draft);
            },
        };
    });
}
