import type {InputModule} from "@/domains/modules/config";
import {isWaiting, type QueueItem} from "@/lib/offline-queue";

/** What the fix page shows for a failed queue item: the matching form, or nothing to edit. */
export type FixTarget =
    | { kind: 'customer', isEdit: boolean }
    | { kind: 'module', module: InputModule }
    | null;

export function fixTargetOf(item: QueueItem): FixTarget {
    if (item.method === 'DELETE') return null;
    // POST /customers, PUT /customers/{reff}
    if (/^\/customers(\/[^/]+)?$/.test(item.path)) return {kind: 'customer', isEdit: item.method === 'PUT'};
    // POST /sk, PUT /sk/{id} (photos are /sk/{id}/photos: not a form)
    const module = item.path.match(/^\/(sk|sr|gas-in)(\/\d+)?$/)?.[1];
    if (module) return {kind: 'module', module: module as InputModule};
    return null;
}

/** Items still waiting for this failed item's record (photos of a new SK made offline). */
export function waitingOn(item: QueueItem, all: QueueItem[]): QueueItem[] {
    if (!item.providesRecord) return [];
    return all.filter((i) => i.group === item.group && i.id !== item.id && isWaiting(i));
}
