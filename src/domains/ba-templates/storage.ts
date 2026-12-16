import {Directory, File, Paths} from 'expo-file-system';
import {useSyncExternalStore} from 'react';

import {downloadBaTemplateBase, fetchBaTemplateFields, fetchBaTemplates} from '@/domains/ba-templates/api';
import type {BaField, BaTemplateMeta} from '@/domains/ba-templates/types';

/*
 * BA templates kept on the phone for the offline preview, per account:
 * Paths.document/ba-templates/{userId}/ holds index.json (the server's list at the last sync)
 * and, per template version, {id}_{version}.pdf (base PDF) + {id}_{version}.json (positions).
 * Synced when the account is online (OfflineSyncProvider); old versions are removed.
 */

function folder(userId: number): Directory {
    const dir = new Directory(Paths.document, 'ba-templates', String(userId));
    if (!dir.exists) dir.create({intermediates: true});
    return dir;
}

const baseName = (t: Pick<BaTemplateMeta, 'id' | 'version'>) => `${t.id}_${t.version}`;

async function readIndex(userId: number): Promise<BaTemplateMeta[]> {
    const file = new File(folder(userId), 'index.json');
    return file.exists ? JSON.parse(await file.text()) as BaTemplateMeta[] : [];
}

function isSaved(userId: number, t: BaTemplateMeta): boolean {
    const name = baseName(t);
    return new File(folder(userId), `${name}.pdf`).exists && new File(folder(userId), `${name}.json`).exists;
}

export type BaTemplateStatus = { saved: number, total: number };

// How many templates are on the phone, for the Data Offline page.
let status: BaTemplateStatus = {saved: 0, total: 0};
const listeners = new Set<() => void>();

function setStatus(next: BaTemplateStatus) {
    status = next;
    listeners.forEach((l) => l());
}

export function useBaTemplateStatus(): BaTemplateStatus {
    return useSyncExternalStore(
        (l) => {
            listeners.add(l);
            return () => listeners.delete(l);
        },
        () => status,
        () => status,
    );
}

/** Shows what is already on the phone (before or without a sync). */
export async function loadBaTemplateStatus(userId: number): Promise<void> {
    const index = (await readIndex(userId)).filter((t) => t.has_fields);
    setStatus({saved: index.filter((t) => isSaved(userId, t)).length, total: index.length});
}

/**
 * Downloads the templates that are new or changed and deletes the files of versions the server no
 * longer lists. A template that fails is skipped (tried again next time).
 */
export function syncBaTemplates(token: string, userId: number): Promise<BaTemplateStatus> {
    // One sync at a time: a second one could delete a file the first is still downloading.
    running ??= runSync(token, userId).finally(() => {
        running = null;
    });
    return running;
}

let running: Promise<BaTemplateStatus> | null = null;

async function runSync(token: string, userId: number): Promise<BaTemplateStatus> {
    const templates = await fetchBaTemplates();
    const dir = folder(userId);
    const usable = templates.filter((t) => t.has_fields);

    let saved = 0;
    for (const t of usable) {
        if (isSaved(userId, t)) {
            saved++;
            continue;
        }
        const name = baseName(t);
        try {
            const pdf = new File(dir, `${name}.pdf`);
            if (pdf.exists) pdf.delete();
            await downloadBaTemplateBase(t.id, pdf, token);
            const fields = await fetchBaTemplateFields(t.id);
            await new File(dir, `${name}.json`).write(JSON.stringify(fields));
            saved++;
        } catch {
            // Left for the next sync.
        }
    }

    const keep = new Set(usable.flatMap((t) => [`${baseName(t)}.pdf`, `${baseName(t)}.json`]));
    keep.add('index.json');
    for (const entry of dir.list()) {
        if (entry instanceof File && !keep.has(entry.name)) entry.delete();
    }
    await new File(dir, 'index.json').write(JSON.stringify(templates));

    const next = {saved, total: usable.length};
    setStatus(next);
    return next;
}

/** The base PDF and positions of a template on the phone, or null when not (yet) saved. */
export async function findBaTemplate(userId: number, templateId: number): Promise<{ pdf: File, fields: BaField[] } | null> {
    const meta = (await readIndex(userId)).find((t) => t.id === templateId);
    if (!meta || !isSaved(userId, meta)) return null;
    const name = baseName(meta);
    const dir = folder(userId);
    return {
        pdf: new File(dir, `${name}.pdf`),
        fields: JSON.parse(await new File(dir, `${name}.json`).text()) as BaField[],
    };
}
