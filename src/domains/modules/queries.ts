import {useInfiniteQuery} from "@tanstack/react-query";

import {fetchModuleList} from "@/domains/modules/api";
import type {ModuleListKey, ModuleStatusFilter} from "@/domains/modules/types";
import {useAuth} from "@/stores/auth";

/** Cache keys. Invalidate `moduleKeys.all(module)` when that module's data changes. */
export const moduleKeys = {
    all: (module: ModuleListKey) => ['modules', module] as const,
    list: (module: ModuleListKey, search: string, status: ModuleStatusFilter) =>
        [...moduleKeys.all(module), 'list', {search, status}] as const,
};

/** Paginated SK / SR / Gas In list: call `fetchNextPage()` when the list reaches the end. */
export function useModuleList(module: ModuleListKey, search: string, status: ModuleStatusFilter) {
    const token = useAuth((s) => s.token);

    return useInfiniteQuery({
        queryKey: moduleKeys.list(module, search, status),
        queryFn: ({pageParam, signal}) => fetchModuleList(module, pageParam, search, status, signal),
        initialPageParam: 1,
        getNextPageParam: (last) => (last.current_page < last.last_page ? last.current_page + 1 : undefined),
        enabled: !!token,
    });
}
