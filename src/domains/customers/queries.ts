import {useInfiniteQuery, useQuery} from '@tanstack/react-query';

import {fetchCustomer, fetchCustomers, fetchProjectRegions} from '@/domains/customers/api';
import {useAuth} from '@/stores/auth';

/** Cache keys for customers. Invalidate `customerKeys.all` after creating/editing/deleting one. */
export const customerKeys = {
    all: ['customers'] as const,
    list: (search: string, status = '') => [...customerKeys.all, 'list', {search, status}] as const,
    detail: (reffId: string) => [...customerKeys.all, 'detail', reffId] as const,
};

/** Paginated customer list: call `fetchNextPage()` when the list reaches the end. */
export function useCustomers(search = '', status = '') {
    const token = useAuth((s) => s.token);

    return useInfiniteQuery({
        queryKey: customerKeys.list(search, status),
        queryFn: ({pageParam, signal}) => fetchCustomers(pageParam, search, status, signal),
        initialPageParam: 1,
        getNextPageParam: (last) => (last.current_page < last.last_page ? last.current_page + 1 : undefined),
        enabled: !!token,
    });
}

export function useCustomer(reffId: string) {
    const token = useAuth((s) => s.token);

    return useQuery({
        queryKey: customerKeys.detail(reffId),
        queryFn: ({signal}) => fetchCustomer(reffId, signal),
        enabled: !!token && reffId !== '',
    });
}

/** Coverage areas of the chosen project (region pickers in the customer form). */
export function useProjectRegions(projectId: number | null) {
    const token = useAuth((s) => s.token);

    return useQuery({
        queryKey: ['projects', 'regions', projectId],
        queryFn: ({signal}) => fetchProjectRegions(projectId as number, signal),
        enabled: !!token && !!projectId,
    });
}
