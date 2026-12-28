import type {CustomerListItem} from '@/domains/customers/types';
import type {FormDraft} from '@/domains/drafts/types';
import {isSentStatus, type TabStatus, tabStatus} from '@/domains/work/status';

/** What the customer list shows about the work: chips per module, and what to go on with. */

export const WORK_MODULES = [
    {module: 'sk', key: 'sk', label: 'SK', field: 'sk_data'},
    {module: 'sr', key: 'sr', label: 'SR', field: 'sr_data'},
    {module: 'gas-in', key: 'gas_in', label: 'Gas In', field: 'gas_in_data'},
] as const;

/** The form this account worked on last. */
export function lastDraft(drafts: FormDraft[], userId: number): FormDraft | null {
    return drafts.filter((d) => d.userId === userId)
        .reduce<FormDraft | null>((last, d) => (last && last.savedAt >= d.savedAt ? last : d), null);
}

/** First customer whose SK and SR are sent and that has no Gas In yet. */
export function waitingForGasIn(items: CustomerListItem[], userModules: string[]): CustomerListItem | null {
    if (!userModules.includes('gas_in')) return null;
    return items.find((c) => c.status !== 'batal' && !c.gas_in_data
        && isSentStatus(c.sk_data?.module_status) && isSentStatus(c.sr_data?.module_status)) ?? null;
}

export function moduleChips(c: CustomerListItem, drafts: FormDraft[], online: boolean | null): { label: string, status: TabStatus }[] {
    return WORK_MODULES.map(({module, label, field}) => ({
        label,
        status: tabStatus({
            draft: drafts.find((d) => d.reff === c.reff_id_pelanggan && d.module === module),
            serverStatus: c[field] ? c[field].module_status ?? 'draft' : null, online,
        }),
    }));
}
