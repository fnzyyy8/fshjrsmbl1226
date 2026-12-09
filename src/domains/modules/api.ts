import {apiRequest, type Paginated} from "@/services/api";
import type {ModuleListItem, ModuleListKey, ModuleStatusFilter} from "@/domains/modules/types";
import {MODULE_LISTS} from "@/domains/modules/types";

/** GET /{sk|sr|gas-in}/list: light paginated list, limited to the account's projects by the server. */
export async function fetchModuleList(
    module: ModuleListKey,
    page: number,
    search: string,
    status: ModuleStatusFilter,
    signal?: AbortSignal,
) {
    const res = await apiRequest<{ success: boolean, data: Paginated<ModuleListItem> }>(
        `/${MODULE_LISTS[module].slug}/list`,
        {
            params: {
                page,
                per_page: 20,
                ...(search.trim() ? {search: search.trim()} : {}),
                ...(status ? {status} : {}),
            },
            signal,
        },
    );
    return res.data;
}
