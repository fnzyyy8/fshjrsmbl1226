import type {NewQueueItem} from "@/lib/offline-queue";
import {apiRequest, type Paginated} from "@/services/api";
import {type ExtraField, extraToApi, INPUT_MODULES, type InputModule} from "@/domains/modules/config";
import type {ModuleDetail, ModuleListItem, ModuleListKey, ModuleStatusFilter} from "@/domains/modules/types";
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

/** GET /{sk|sr|gas-in}/{id}/detail: header, materials and uploaded photos for the edit pages. */
export async function fetchModuleDetail(module: InputModule, id: string, signal?: AbortSignal) {
    const res = await apiRequest<{ success: boolean, data: ModuleDetail }>(`/${module}/${id}/detail`, {signal});
    return res.data;
}

/*
 * Sending SK / SR / Gas In: the functions below build offline-queue items, sent with
 * sendOrQueue() or offlineQueue.enqueue() (src/lib/offline-queue.ts) so they also work offline.
 */

/** Header as the store / update endpoints validate it (date, notes, extras, materials). '' = empty. */
export type ModuleFields = Record<string, string>;

/**
 * The fields the earlier steps passed on in the route params (tanggal, notes, extras by column
 * name, materials as JSON), in the shape the store / update endpoints expect.
 */
export function moduleFieldsFromParams(
    module: InputModule,
    params: Record<string, string | string[] | undefined>,
): ModuleFields {
    const input = INPUT_MODULES[module];
    const text = (key: string) => {
        const value = params[key];
        return (Array.isArray(value) ? value[0] : value) ?? '';
    };

    // Every value as text: '' reaches Laravel as null (ConvertEmptyStringsToNull).
    const fields: ModuleFields = {
        reff_id_pelanggan: text('reff'),
        [input.dateField]: text('tanggal'),
        notes: text('notes'),
    };
    for (const field of input.extraFields as ExtraField[]) {
        fields[field.key] = extraToApi(field, text(field.key));
    }
    // SK / SR: sent only when picked, so an empty value never clears the saved source.
    if (input.isometric && text('isometric_source')) fields.isometric_source = text('isometric_source');
    // SK / SR: time of the pneumatic "start" photo, sent only when one was taken (never cleared).
    if (input.isometric && text('pneumatic_start_at')) fields.pneumatic_start_at = text('pneumatic_start_at');
    const materials = text('materials');
    Object.assign(fields, materials ? JSON.parse(materials) as ModuleFields : {});

    return fields;
}

/** "SK 00123", the start of every outbox label of a module record. */
export function moduleLabel(module: InputModule, reff: string): string {
    return `${INPUT_MODULES[module].title.replace('Tambah ', '')} ${reff}`;
}

/**
 * POST /{sk|sr|gas-in} (new, status draft) or PUT /{sk|sr|gas-in}/{id} (edit).
 * A new record is the head of `group`: its id fills the photos' path once it is created.
 */
export function moduleSaveRequest(
    module: InputModule,
    label: string,
    fields: ModuleFields,
    id: string | number | undefined,
    group: string,
): NewQueueItem {
    return id
        ? {label: `${label} – data`, method: 'PUT', path: `/${module}/${id}`, fields, files: [], group}
        : {label: `${label} – data`, method: 'POST', path: `/${module}`, fields, files: [], group, providesRecord: true};
}

/**
 * POST /{sk|sr|gas-in}/{id}/photos (sent for review) or /photos/draft (kept as draft); the server
 * replaces an earlier photo of the same slot. `id` may be RECORD_PLACEHOLDER while the record waits offline.
 */
export function modulePhotoRequest(
    module: InputModule,
    id: string | number,
    slot: { key: string, label: string },
    file: { uri: string, name: string, type: string },
    draft: boolean,
    label: string,
    group: string,
): NewQueueItem {
    return {
        label: `${label} – foto ${slot.label}`,
        method: 'POST',
        path: `/${module}/${id}/photos${draft ? '/draft' : ''}`,
        fields: {slot_type: slot.key},
        files: [{field: 'file', ...file}],
        group,
    };
}

/** DELETE /{sk|sr|gas-in}/{id}: removes the record and its photos (also on Drive). */
export function moduleDeleteRequest(module: InputModule, id: number, label: string): NewQueueItem {
    return {label: `${label} – hapus`, method: 'DELETE', path: `/${module}/${id}`, fields: {}, files: []};
}

/**
 * POST /{sk|sr|gas-in}/{id}/submit: sends the record's draft photos for review once every required
 * photo is there. For an edit that completes a record saved as draft; online only, never queued.
 */
/**
 * POST /{sk|sr|gas-in}/{id}/submit: the record's draft photos go for review (server refuses while a
 * required photo is missing). `id` may be RECORD_PLACEHOLDER: queued after the record and its photos.
 */
export function moduleSubmitRequest(module: InputModule, id: string | number, label: string, group: string): NewQueueItem {
    return {label: `${label} – kirim untuk review`, method: 'POST', path: `/${module}/${id}/submit`, fields: {}, files: [], group};
}

/** DELETE /{sk|sr|gas-in}/{id}/photos/{slot}: removes an uploaded photo. Online only, never queued. */
export function deleteModulePhoto(module: InputModule, id: string | number, slot: string) {
    return apiRequest<{ success: boolean, message: string }>(`/${module}/${id}/photos/${slot}`, {method: 'DELETE'});
}
