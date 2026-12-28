import {useStore} from 'zustand';

import {expoFiles} from '@/domains/drafts/expo-files';
import {createDraftStorage} from '@/domains/drafts/storage';
import {createDraftStore, type DraftStoreState} from '@/domains/drafts/store';
import {type DraftRef, draftKey, type FormDraft} from '@/domains/drafts/types';

/** The drafts on this phone. The only place that connects them to the real files. */
export const draftStorage = createDraftStorage(expoFiles);
export const draftStore = createDraftStore(draftStorage);

export function useDraftStore<T>(select: (s: DraftStoreState) => T): T {
    return useStore(draftStore, select);
}

export function useDraft(ref: DraftRef | null): FormDraft | undefined {
    return useDraftStore((s) => ref ? s.drafts[draftKey(ref)] : undefined);
}
