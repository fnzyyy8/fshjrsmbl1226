import {MATERIAL_MODULES} from '@/domains/material/items';
import {PHOTO_MODULES} from '@/domains/photos/slots';
import type {QueueItem} from '@/lib/offline-queue';

/*
 * A BA the server still calls "not ready" may be ready on the phone: SK / SR / Gas In made without
 * signal waits in the outbox with its materials and photos. Then the customer may sign (with the
 * offline preview); the server checks again when the outbox is sent (BaSignatureService::checkReadiness),
 * and the signature is sent after the data, in outbox order.
 */

/** BA module ('sk', 'sr', 'gas_in') to its API path / photo module. */
const PATHS: Record<string, 'sk' | 'sr' | 'gas-in'> = {sk: 'sk', sr: 'sr', gas_in: 'gas-in'};

/** Isometric BAs also need the drawing, made on the web: never ready from the outbox. */
const FROM_OUTBOX = new Set(['ba_sk', 'ba_sr', 'ba_mgrt', 'ba_gas_in']);

/** jumlah_tungku is not a material for the server's readiness check. */
const NOT_MATERIAL = new Set(['jumlah_tungku']);

export function readyInOutbox(items: QueueItem[], reff: string, baType: string, module: string): boolean {
    const path = PATHS[module];
    if (!path || !FROM_OUTBOX.has(baType)) return false;

    const saves = items.filter((i) => i.method !== 'DELETE'
        && new RegExp(`^/${path}(?:/[^/]+)?$`).test(i.path)
        && i.fields.reff_id_pelanggan === reff);
    if (!saves.length) return false;

    if (path !== 'gas-in') {
        const materials = MATERIAL_MODULES[path].groups
            .flatMap((g) => g.items.map((item) => item.key))
            .filter((key) => !NOT_MATERIAL.has(key));
        const hasMaterial = saves.some((s) => materials.some((key) => Number(s.fields[key] ?? 0) > 0));
        if (!hasMaterial) return false;
    }

    // Photos of this record: same group as its save (a new record's id is not known yet).
    const groups = new Set(saves.map((s) => s.group).filter(Boolean));
    const photoPath = new RegExp(`^/${path}/[^/]+/photos(?:/draft)?$`);
    const taken = new Set(items
        .filter((i) => photoPath.test(i.path) && i.group && groups.has(i.group))
        .map((i) => i.fields.slot_type));

    return PHOTO_MODULES[path].slots
        .filter((slot) => slot.key !== 'isometrik_scan')
        .every((slot) => taken.has(slot.key));
}
