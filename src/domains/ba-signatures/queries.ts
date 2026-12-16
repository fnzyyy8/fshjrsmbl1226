import {useQuery} from '@tanstack/react-query';

import {downloadBaPdf, fetchBaStatuses, saveBaData} from '@/domains/ba-signatures/api';
import {fetchCustomer} from '@/domains/customers/api';
import {customerKeys} from '@/domains/customers/queries';
import {queryClient} from '@/lib/query-client';
import {useAuth} from '@/stores/auth';

/** Cache keys for BA signatures. Invalidate `baKeys.customer(reff)` after a signature is sent. */
export const baKeys = {
    all: ['ba-signatures'] as const,
    customer: (reff: string) => [...baKeys.all, reff] as const,
};

/** Signature status of every BA of the customer the account may sign (kept in the offline cache). */
export function useBaStatuses(reff: string) {
    const token = useAuth((s) => s.token);

    return useQuery({
        queryKey: baKeys.customer(reff),
        queryFn: ({signal}) => fetchBaStatuses(reff, signal),
        enabled: !!token && reff !== '',
    });
}

/**
 * Makes a customer ready for signing without signal: its detail page, its BA statuses and
 * the PDF of every BA that can be signed and the values for the offline preview are stored on the phone. Best effort: a BA whose
 * PDF cannot be made yet is skipped. Call while online, e.g. after "Simpan offline".
 */
export async function prepareBaOffline(reff: string, token: string): Promise<void> {
    await queryClient.prefetchQuery({queryKey: customerKeys.detail(reff), queryFn: () => fetchCustomer(reff)});
    const list = await queryClient.fetchQuery({
        queryKey: baKeys.customer(reff),
        queryFn: () => fetchBaStatuses(reff),
        staleTime: 0,
    });

    // Values for the offline preview (made on the phone when data changes without signal).
    await saveBaData(reff).catch(() => undefined);

    const toSign = Object.values(list.signatures).filter((s) => s.can_preview_and_sign && !s.signed);
    for (const status of toSign) {
        try {
            await downloadBaPdf(reff, status.ba_type, token);
        } catch {
            // An older saved PDF, if any, stays; the sign page warns when there is none.
        }
    }
}
