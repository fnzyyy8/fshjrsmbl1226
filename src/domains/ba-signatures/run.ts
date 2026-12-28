import {SIGNABLE_FROM_PHONE} from '@/domains/ba-signatures/outbox-readiness';
import type {BaStatus} from '@/domains/ba-signatures/types';
import type {FormDraft} from '@/domains/drafts/types';
import {fieldsFromFormValues} from '@/domains/modules/fields';

/*
 * The customer signs every ready document in one go, one after another: which documents are ready,
 * which follow later, and what comes next.
 */

export type BaModule = 'sk' | 'sr' | 'gas_in';

export type DocumentGroups = {
    ready: BaStatus[],
    /** Their form is not complete yet, or they cannot be made right now. */
    later: BaStatus[],
    done: BaStatus[],
    total: number,
};

const MODULE_ORDER: string[] = ['sk', 'sr', 'gas_in'];

export function groupDocuments({statuses, phone, queued, online, missingPhotos}: {
    statuses: BaStatus[],
    /**
     * Per module: complete on the phone (sent before signing, or signed on the preview), incomplete,
     * or 'server' when the phone has nothing newer than the server.
     */
    phone: Record<BaModule, 'complete' | 'incomplete' | 'server'>,
    /** ba_type of signatures still waiting on the phone. */
    queued: Set<string>,
    online: boolean,
    /** Modules whose server record still misses a required photo, the isometric sheet included. */
    missingPhotos: Set<BaModule>,
}): DocumentGroups {
    const groups: DocumentGroups = {ready: [], later: [], done: [], total: 0};
    // Stable sort: inside a module the server's order stays.
    const sorted = [...statuses].sort((a, b) => MODULE_ORDER.indexOf(a.module) - MODULE_ORDER.indexOf(b.module));

    for (const status of sorted) {
        const signed = status.signed || queued.has(status.ba_type);
        const fromPhone = SIGNABLE_FROM_PHONE.has(status.ba_type);
        // An isometric BA nobody can make yet is drawn on the web: it holds nothing back.
        if (!signed && !status.can_preview_and_sign && !fromPhone) continue;

        const module = status.module as BaModule;
        const state = phone[module];
        const ready = state === 'incomplete' ? false
            : !fromPhone ? online && status.can_preview_and_sign
                : state === 'complete' || (status.can_preview_and_sign && !missingPhotos.has(module));
        (signed ? groups.done : ready ? groups.ready : groups.later).push(status);
        groups.total++;
    }
    return groups;
}

/**
 * The documents of a run, just before it starts. `fresh` is what the server says after the drafts were
 * sent, null when it cannot be reached: then the phone's own preview is signed. `unsent` are modules
 * whose newest data the server refused or did not get: its document would show old values.
 */
export function planRun({ready, fresh, unsent}: {
    ready: BaStatus[], fresh: Record<string, BaStatus> | null, unsent: Set<string>,
}): { run: BaStatus[], held: { label: string, reason: string }[] } {
    const run: BaStatus[] = [];
    const held: { label: string, reason: string }[] = [];
    for (const doc of ready) {
        const now = fresh?.[doc.ba_type];
        if (now?.signed) continue;
        const reason = !fresh ? (SIGNABLE_FROM_PHONE.has(doc.ba_type) ? null : 'Butuh sinyal')
            : unsent.has(doc.module) ? 'Data terbaru belum terkirim ke server'
                : now?.can_preview_and_sign ? null : now?.blocked_reason ?? 'Belum siap';
        if (reason) held.push({label: doc.short_label, reason});
        else run.push(doc);
    }
    return {run, held};
}

/** The document after `current` in this run; null after the last one. */
export function nextDocument(run: string[], current: string): string | null {
    const index = run.indexOf(current);
    return index < 0 ? null : run[index + 1] ?? null;
}

/** Table of the BA placeholders, per API module. */
export const MODULE_TABLES: Record<string, string> = {sk: 'sk_data', sr: 'sr_data', 'gas-in': 'gas_in_data'};

/** What the customer's drafts say, as placeholder keys ("sk_data.tanggal_instalasi"). */
export function draftBaValues(drafts: FormDraft[], reff: string): Record<string, string> {
    return Object.fromEntries(drafts.filter((d) => d.reff === reff).flatMap((d) =>
        Object.entries(fieldsFromFormValues(d.module, d.reff, d.values))
            .map(([column, value]) => [`${MODULE_TABLES[d.module]}.${column}`, value])));
}
