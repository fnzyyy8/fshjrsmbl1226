import {useMemo} from 'react';

import {baSignaturePath} from '@/domains/ba-signatures/api';
import {useBaStatuses} from '@/domains/ba-signatures/queries';
import {type BaModule, type DocumentGroups, groupDocuments} from '@/domains/ba-signatures/run';
import type {BaStatus} from '@/domains/ba-signatures/types';
import {missingOf} from '@/domains/drafts/completeness';
import {type LockState, signaturePending} from '@/domains/drafts/dependents';
import {draftKey} from '@/domains/drafts/types';
import {phoneState} from '@/domains/work/record';
import {serverModule, type WorkModule} from '@/domains/work/use-module-record';
import {type QueueItem, useQueueItems} from '@/lib/offline-queue';

export type WorkDocuments = {
    /** Every BA this account may sign, as the server last told it. */
    statuses: BaStatus[],
    groups: DocumentGroups,
    /** Signatures on the phone, by ba_type. */
    queued: Map<string, QueueItem>,
    loading: boolean,
    error: string | null,
    refetch: ReturnType<typeof useBaStatuses>['refetch'],
};

/** The BA documents of the customer: what can be signed now, what follows, what is done. */
export function useDocuments(userId: number, reff: string, modules: WorkModule[], online: boolean): WorkDocuments {
    const {data, error, isPending, fetchStatus, refetch} = useBaStatuses(reff);
    const items = useQueueItems();
    const statuses = useMemo(() => Object.values(data?.signatures ?? {}), [data]);

    const queued = new Map(statuses.flatMap((s) => {
        const item = items.find((i) => i.userId === userId && i.method === 'POST' && i.path === baSignaturePath(reff, s.ba_type));
        return item ? [[s.ba_type, item] as const] : [];
    }));
    const phone: Record<BaModule, ReturnType<typeof phoneState>> = {sk: 'server', sr: 'server', gas_in: 'server'};
    const missingPhotos = new Set<BaModule>();
    for (const w of modules) {
        phone[serverModule(w.module)] = phoneState(w.draft);
        if (w.detail && missingOf(w.module, w.view).some((m) => m.step === 'photos')) missingPhotos.add(serverModule(w.module));
    }

    return {
        statuses, queued,
        groups: groupDocuments({statuses, phone, queued: new Set(queued.keys()), online, missingPhotos}),
        loading: isPending && fetchStatus === 'fetching',
        error: data ? null : error?.message ?? null,
        refetch,
    };
}

/** What a customer signature locks in this form. */
export function lockOf(w: WorkModule, documents: WorkDocuments, items: QueueItem[]): LockState {
    const own = documents.statuses.filter((s) => s.module === serverModule(w.module));
    return {
        signed: own.some((s) => s.signed),
        signatureWaiting: own.some((s) => documents.queued.has(s.ba_type)) || signaturePending(items, draftKey(w.ref)),
        dataLock: w.draft?.base?.dataLock ?? w.detail?.data_lock ?? null,
    };
}
