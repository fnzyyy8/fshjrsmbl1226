import type {Conflict, FormDraft, ServerSnapshot} from '@/domains/drafts/types';
import {conversionKey} from '@/domains/material/conversion';
import {MATERIAL_MODULES, type MaterialGroup, type MaterialModule} from '@/domains/material/items';
import {type ExtraField, INPUT_MODULES, type InputModule} from '@/domains/modules/config';
import {type FormValues, formValuesFromDetail} from '@/domains/modules/fields';
import type {ModuleDetail} from '@/domains/modules/types';
import {PHOTO_MODULES} from '@/domains/photos/slots';

/*
 * Phone, server and `base` (what both had the last time they were the same) compared per field, so
 * nobody's change is overwritten without a question.
 */

export type MergeResult =
    | {
        kind: 'ok', values: FormValues, needsPut: boolean,
        /** Phone photos the server replaced or removed since. */
        dropPhotos: string[],
        /** Photos that did arrive although the answer was lost: not sent again. */
        uploaded: string[],
    }
    | { kind: 'conflict', conflicts: Conflict[], serverOnly: boolean };

export function snapshotOf(module: InputModule, detail: ModuleDetail): ServerSnapshot {
    return {
        values: formValuesFromDetail(module, detail),
        photos: detail.photos ?? {},
        moduleStatus: detail.module_status ?? null,
        dataLock: detail.data_lock ?? null,
    };
}

function materialItems(module: InputModule) {
    if (!INPUT_MODULES[module].hasMaterial) return [];
    const groups: MaterialGroup[] = MATERIAL_MODULES[module as MaterialModule].groups;
    return groups.flatMap((group) => group.items);
}

/** Label of a form field, as the worker sees it. */
export function fieldLabel(module: InputModule, key: string): string {
    const input = INPUT_MODULES[module];
    if (key === 'tanggal') return input.dateLabel;
    if (key === 'notes') return 'Keterangan';
    if (key === 'isometric_source') return 'Sumber Isometrik';
    if (key === 'pneumatic_start_at') return 'Waktu Foto Pneumatic Start';
    const prefix = conversionKey('');
    if (key.startsWith(prefix)) return `Alat konversi ${key.slice(prefix.length)}`;
    return (input.extraFields as ExtraField[]).find((f) => f.key === key)?.label
        ?? materialItems(module).find((item) => item.key === key)?.label
        ?? key;
}

/** Counts and measurements; everything else (serial numbers!) is text. */
function isNumeric(module: InputModule, key: string): boolean {
    if (key.startsWith(conversionKey(''))) return true;
    const kind = (INPUT_MODULES[module].extraFields as ExtraField[]).find((f) => f.key === key)?.kind;
    return kind === 'decimal' || kind === 'integer' || materialItems(module).some((item) => item.key === key);
}

export function sameValue(module: InputModule, key: string, a: string | undefined, b: string | undefined): boolean {
    const left = (a ?? '').trim();
    const right = (b ?? '').trim();
    if (left === right) return true;
    if (!left || !right || !isNumeric(module, key)) return false;
    return Number(left.replace(',', '.')) === Number(right.replace(',', '.'));
}

/** The server's value may be taken: the phone did not change this field. */
function followsServer(d: FormDraft, key: string): boolean {
    return d.base ? sameValue(d.module, key, d.values[key], d.base.values[key]) : !(d.values[key] ?? '').trim();
}

export function mergeDraft(d: FormDraft, server: ServerSnapshot, opts: { signaturePending: boolean }): MergeResult {
    const {module} = d;
    const locked = !!server.dataLock;
    const values: FormValues = {...d.values};
    const conflicts: Conflict[] = [];
    let needsPut = false;

    for (const key of new Set([...Object.keys(d.values), ...Object.keys(server.values)])) {
        const local = d.values[key];
        const theirs = server.values[key];
        if (sameValue(module, key, local, theirs)) continue;

        const serverChanged = !d.base || !sameValue(module, key, d.base.values[key], theirs);
        const phoneChanged = !followsServer(d, key);
        // The customer already read the old value: a change from the server is never taken silently.
        if ((phoneChanged && (serverChanged || locked)) || (!phoneChanged && opts.signaturePending)) {
            conflicts.push({
                kind: 'value', key, label: fieldLabel(module, key), local: local ?? '', server: theirs ?? '',
            });
        } else if (phoneChanged) {
            needsPut = true;
        } else {
            values[key] = theirs ?? '';
        }
    }

    const dropPhotos: string[] = [];
    const uploaded: string[] = [];
    for (const [slot, own] of Object.entries(d.photos)) {
        const theirs = server.photos[slot];
        const old = d.base?.photos[slot];
        const sent = own.uploadedRevision >= own.revision;
        // Set since the last base: we uploaded to this slot ourselves, maybe an earlier photo.
        const ours = own.sendingRevision !== undefined;
        // The server moves the files itself once the CGP approved them.
        const changed = !!theirs && theirs.status !== 'cgp_approved' && theirs.url !== old?.url;

        if (sent) {
            if (!ours && (changed || !theirs)) dropPhotos.push(slot);
        } else if (changed && ours) {
            if (own.sendingRevision === own.revision) uploaded.push(slot);
        } else if (changed) {
            const label = PHOTO_MODULES[module].slots.find((s) => s.key === slot)?.label ?? slot;
            conflicts.push({kind: 'photo', key: slot, label, local: 'Foto di HP ini', server: 'Foto di server'});
        }
    }

    if (conflicts.length > 0) {
        return {kind: 'conflict', conflicts, serverOnly: locked && conflicts.some((c) => c.kind === 'value')};
    }
    return {kind: 'ok', values, needsPut, dropPhotos, uploaded};
}

/** The worker's answer, for every conflicting field at once. The server's record becomes the base. */
export function resolveConflict(d: FormDraft, choice: 'local' | 'server'): FormDraft {
    const server = d.problem?.server;
    if (!server) return d;
    const asked = new Set((d.problem?.conflicts ?? []).map((c) => `${c.kind}:${c.key}`));

    const values = {...d.values};
    for (const [key, theirs] of Object.entries(server.values)) {
        // Fields nobody was asked about still follow the server when only the server changed them.
        const take = asked.has(`value:${key}`) ? choice === 'server' : followsServer(d, key);
        if (take) values[key] = theirs;
    }
    const photos = Object.fromEntries(
        Object.entries(d.photos).filter(([slot]) => choice === 'local' || !asked.has(`photo:${slot}`)));

    const {problem: _solved, ...rest} = d;
    return {...rest, values, photos, base: server, revision: choice === 'local' ? d.revision + 1 : d.revision};
}
