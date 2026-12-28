import {useQuery} from '@tanstack/react-query';
import {useMemo, useState} from 'react';

import {toDateString} from '@/components/form-date-field';
import {lookupCustomer} from '@/domains/customers/api';
import {useCustomer} from '@/domains/customers/queries';
import {useDraft} from '@/domains/drafts';
import {snapshotOf} from '@/domains/drafts/merge';
import type {DraftRef, FormDraft} from '@/domains/drafts/types';
import {INPUT_MODULES, type InputModule} from '@/domains/modules/config';
import {formValuesFromDetail} from '@/domains/modules/fields';
import {useModuleDetail} from '@/domains/modules/queries';
import type {ModuleDetail} from '@/domains/modules/types';
import {moduleRecord, type ModuleRecord, viewOf, waitsInOldQueue} from '@/domains/work/record';
import {useQueueItems} from '@/lib/offline-queue';
import {useIsOnline} from '@/lib/offline-sync';
import {can} from '@/lib/roles';
import type {User} from '@/services/api';

/** "gas-in" as the customer and signature answers name it. */
export type ServerModule = 'sk' | 'sr' | 'gas_in';
export const serverModule = (module: InputModule) => module.replace('-', '_') as ServerModule;

export const moduleName = (module: InputModule) => INPUT_MODULES[module].title.replace('Tambah ', '');

/** The customer's short data; without signal from the phone (Data Offline, then a draft's customer). */
export function useCustomerLookup(reff: string) {
    return useQuery({
        queryKey: ['customers', 'lookup', reff] as const,
        queryFn: ({signal}) => lookupCustomer(reff, signal),
        enabled: !!reff,
        // Also run without signal: lookupCustomer() then answers with the phone's data.
        networkMode: 'always',
        refetchOnReconnect: true,
    });
}

/** One form of a customer: the draft, the saved record and what may be done with them. */
export type WorkModule = {
    module: InputModule,
    name: string,
    ref: DraftRef,
    draft: FormDraft | undefined,
    /** The draft, or the saved record in the same shape. */
    view: FormDraft,
    /** Start of a draft that does not exist yet. */
    seed: Partial<FormDraft>,
    detail: ModuleDetail | undefined,
    record: ModuleRecord,
    /** module_status; null = none, undefined = not known. */
    serverStatus: string | null | undefined,
};

/** `enabled` false: the account does not have this module. */
export function useModuleRecord(user: User, reff: string, module: InputModule, enabled: boolean): WorkModule {
    const online = useIsOnline();
    const [today] = useState(() => toDateString(new Date()));
    const ref = useMemo<DraftRef>(() => ({userId: user.id, reff, module}), [user.id, reff, module]);
    const draft = useDraft(enabled ? ref : null);
    const oldItems = useQueueItems();

    const lookup = useCustomerLookup(enabled ? reff : '');
    const customer = useCustomer(enabled ? reff : '');
    const key = serverModule(module);
    const moduleStatus = lookup.data?.modules?.[key];
    const found = customer.data && (customer.data[`${key}_data`] ?? null);
    const recordId = found?.id ?? draft?.recordId;
    const detail = useModuleDetail(enabled ? module : undefined, recordId === undefined ? undefined : String(recordId));

    const seed = useMemo<Partial<FormDraft>>(() => detail.data ? {
        recordId: detail.data.id, values: formValuesFromDetail(module, detail.data), base: snapshotOf(module, detail.data),
    } : {values: {tanggal: today}}, [detail.data, module, today]);

    const record = moduleRecord({
        name: moduleName(module), draft,
        lookup: lookup.data && {status: lookup.data.status, moduleStatus},
        lookupError: lookup.error?.message,
        record: found, recordError: customer.error?.message,
        detail: detail.data && {status: detail.data.module_status}, detailError: detail.error?.message,
        online, inOldQueue: waitsInOldQueue(oldItems.filter((i) => i.userId === user.id), module, reff),
        canEdit: (status) => can.editModule(user, key, status),
    });

    return {
        module, name: moduleName(module), ref, draft, view: viewOf(ref, draft, seed), seed, detail: detail.data, record,
        serverStatus: detail.data?.module_status ?? (found === null ? null : found?.module_status ?? moduleStatus),
    };
}
