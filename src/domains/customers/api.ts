import type {NewQueueItem} from "@/lib/offline-queue";
import {ApiError, apiRequest, type Paginated} from "@/services/api";
import {readDraftCustomer} from "@/domains/drafts/customers";
import {findOfflineCustomer} from "@/domains/offline-customers/storage";
import {useAuth} from "@/stores/auth";
import type {
    CustomerDetail,
    CustomerFormValues,
    CustomerListItem,
    CustomerLookup,
    ProjectRegions,
} from "@/domains/customers/types";
import {lookupCustomerDummy, USE_DUMMY} from "@/domains/customers/dummy";

/** The signed-in token is attached by the axios client in src/services/api.ts. */
export async function fetchCustomers(page = 1, search = '', status = '', signal?: AbortSignal) {
    const trimmedSearch = search.trim();
    const res = await apiRequest<{ success: boolean, data: Paginated<CustomerListItem> }>('/customers', {
        params: {
            page,
            per_page: 20,
            ...(trimmedSearch ? {search: trimmedSearch} : {}),
            ...(status ? {status} : {}),
        },
        signal,
    });

    return res.data;
}

export async function fetchCustomer(reffId: string, signal?: AbortSignal) {
    const res = await apiRequest<{ success: boolean, data: CustomerDetail }>(
        `/customers/${encodeURIComponent(reffId)}`,
        {signal},
    );

    return res.data;
}

/** Coverage areas of a project, for the region pickers. */
export async function fetchProjectRegions(projectId: number, signal?: AbortSignal) {
    const res = await apiRequest<{ success: boolean, data: ProjectRegions }>(
        `/projects/${projectId}/regions`,
        {signal},
    );

    return res.data;
}

/**
 * Normalizes Reff ID to match the server (`App\Helpers\ReffIdHelper::normalize`):
 * trim, uppercase, and zero-pad purely numeric IDs to 8 digits.
 */
export function normalizeReffId(raw: string): string {
    const upper = raw.trim().toUpperCase();
    if (/^\d+$/.test(upper) && upper.length < 8) {
        return upper.padStart(8, '0');
    }
    return upper;
}

/** GET /customers/validate-reff/{reff}: short customer data for the SK / SR / Gas In forms. 404 = not found. */
export async function lookupCustomer(reffId: string, signal?: AbortSignal): Promise<CustomerLookup> {
    const reff = normalizeReffId(reffId);
    if (USE_DUMMY) return lookupCustomerDummy(reff);

    try {
        const res = await apiRequest<{ success: boolean, data: CustomerLookup }>(
            `/customers/validate-reff/${encodeURIComponent(reff)}`,
            {signal},
        );
        return res.data;
    } catch (e) {
        // No connection (status 0): fall back to the customers this account saved on the phone, then to
        // the ones it has a form draft of.
        // A real server answer (404, 403...) is trusted and never replaced by phone data.
        const user = useAuth.getState().user;
        if (e instanceof ApiError && e.status === 0 && user) {
            const saved = await findOfflineCustomer(user, reff);
            if (saved) return {...saved.customer, offline_saved_at: saved.saved_at};
            const drafted = await readDraftCustomer(user.id, reff);
            if (drafted) return drafted;
        }
        throw e;
    }
}

/** Form values → request fields; empty optional fields are left out. */
function toFields(values: CustomerFormValues): Record<string, string> {
    const fields: Record<string, string> = {};
    for (const [key, value] of Object.entries(values)) {
        const trimmed = value.trim();
        if (trimmed !== '') fields[key] = trimmed;
    }
    if (fields.reff_id_pelanggan) {
        fields.reff_id_pelanggan = normalizeReffId(fields.reff_id_pelanggan);
    }

    return fields;
}

/*
 * Create and edit are offline-queue items. Create goes with sendOrQueue() (src/lib/offline-queue.ts)
 * and waits on the phone while there is no signal; edit goes with sendOnline() and needs a connection.
 */

/** POST /customers (new customers start as "pending" until validated). */
export function createCustomerRequest(values: CustomerFormValues): NewQueueItem {
    const fields = toFields(values);
    return {
        label: `Calon pelanggan ${fields.reff_id_pelanggan} – ${fields.nama_pelanggan}`,
        method: 'POST',
        path: '/customers',
        fields,
        files: [],
    };
}

/** PUT /customers/{reff}. The reff id itself is not changed from the app. */
export function updateCustomerRequest(
    reffId: string,
    values: CustomerFormValues,
    expectedUpdatedAt?: string | null,
): NewQueueItem {
    const fields: Record<string, string> = {
        ...toFields(values),
        reff_id_pelanggan: normalizeReffId(reffId),
        ...(expectedUpdatedAt ? {expected_updated_at: expectedUpdatedAt} : {}),
    };
    return {
        label: `Edit pelanggan ${fields.reff_id_pelanggan} – ${fields.nama_pelanggan}`,
        method: 'PUT',
        path: `/customers/${encodeURIComponent(reffId)}`,
        fields,
        files: [],
    };
}

/*
 * Validate / reject / delete need a connection: they act on the current server state
 * (a customer may have been validated or changed meanwhile), so they are not queued.
 */

export function validateCustomer(reffId: string, notes: string) {
    return apiRequest<{ success: boolean, message: string }>(`/customers/${encodeURIComponent(reffId)}/validate`, {
        method: 'POST',
        body: notes.trim() ? {notes: notes.trim()} : {},
    });
}

export function rejectCustomer(reffId: string, notes: string) {
    return apiRequest<{ success: boolean, message: string }>(`/customers/${encodeURIComponent(reffId)}/reject`, {
        method: 'POST',
        body: {notes: notes.trim()},
    });
}

/** Deletes the customer together with its SK/SR/Gas In data (admin / super admin only). */
export function deleteCustomer(reffId: string) {
    return apiRequest<{ success: boolean, message: string }>(`/customers/${encodeURIComponent(reffId)}`, {
        method: 'DELETE',
    });
}
