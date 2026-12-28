import {type DraftRef, draftKey, type FormDraft} from '@/domains/drafts/types';

/*
 * Drafts on the phone: <userId>/<reff>__<module>.json plus a folder with its photos. All file access
 * goes through DraftFiles (expo-files.ts on the phone), so the rules here are tested without one.
 */

/** Paths are relative to the draft folder. */
export type DraftFiles = {
    /** Names in the folder; none when it does not exist. */
    list(dir: string): Promise<string[]>,
    /** null when the file does not exist. */
    read(path: string): Promise<string | null>,
    write(path: string, text: string): Promise<void>,
    move(from: string, to: string): Promise<void>,
    /** A file, or a folder with everything in it. Nothing there is fine. */
    remove(path: string): Promise<void>,
    copyIn(uri: string, path: string): Promise<void>,
    exists(path: string): boolean,
    uri(path: string): string,
};

export type DraftStorage = ReturnType<typeof createDraftStorage>;

/** Safe as a file name and as a secure store key; different texts never share a name. */
export function safeName(text: string): string {
    return text.replace(/[^A-Za-z0-9-]/g, (c) => `_${c.codePointAt(0)?.toString(16)}_`);
}

function baseOf(ref: DraftRef): string {
    return `${ref.userId}/${safeName(ref.reff)}__${ref.module}`;
}

function parse(text: string | null): FormDraft | null {
    try {
        const draft = text ? JSON.parse(text) as FormDraft : null;
        return draft?.version === 1 && !!draft.reff && !!draft.module ? draft : null;
    } catch {
        return null;
    }
}

const filesOf = (d: FormDraft) => new Set(Object.values(d.photos).map((p) => p.file));

export function createDraftStorage(files: DraftFiles) {
    /** Writes of one draft run one after another. */
    const queues = new Map<string, Promise<unknown>>();
    /** Photo files of the last saved version, to remove the ones a newer version no longer uses. */
    const saved = new Map<string, Set<string>>();

    function serial<T>(key: string, task: () => Promise<T>): Promise<T> {
        const next = (queues.get(key) ?? Promise.resolve()).then(task, task);
        queues.set(key, next.catch(() => undefined));
        return next;
    }

    return {
        /** The account's drafts. Files that cannot be read are set aside and named in `broken`. */
        async loadAll(userId: number): Promise<{ drafts: FormDraft[], broken: string[] }> {
            const names = await files.list(String(userId));
            const bases = new Set(names.filter((n) => /\.json(\.tmp)?$/.test(n)).map((n) => n.replace(/\.json(\.tmp)?$/, '')));
            const drafts: FormDraft[] = [];
            const broken: string[] = [];

            for (const name of bases) {
                const path = `${userId}/${name}.json`;
                // A complete .tmp is newer: the app stopped before it could take the draft's place.
                const draft = parse(await files.read(`${path}.tmp`)) ?? parse(await files.read(path));
                if (draft) {
                    drafts.push(draft);
                    saved.set(draftKey(draft), filesOf(draft));
                    continue;
                }
                broken.push(name);
                const left = names.includes(`${name}.json`) ? path : `${path}.tmp`;
                await files.remove(`${path}.broken`);
                await files.move(left, `${path}.broken`);
                await files.remove(`${path}.tmp`);
            }
            return {drafts, broken};
        },

        save(d: FormDraft): Promise<void> {
            const key = draftKey(d);
            return serial(key, async () => {
                const path = `${baseOf(d)}.json`;
                await files.write(`${path}.tmp`, JSON.stringify(d));
                await files.remove(path);
                await files.move(`${path}.tmp`, path);

                const used = filesOf(d);
                for (const old of saved.get(key) ?? []) {
                    // Cleanup only: a file that stays behind does no harm.
                    if (!used.has(old)) await files.remove(old).catch(() => undefined);
                }
                saved.set(key, used);
            });
        },

        /** Copies a new photo into the draft's folder; answers its relative path. */
        async addPhoto(ref: DraftRef, slot: string, revision: number, uri: string): Promise<string> {
            const ext = /\.([A-Za-z0-9]{1,5})(?:\?.*)?$/.exec(uri)?.[1].toLowerCase() ?? 'jpg';
            // The time keeps a new file apart from an earlier one with the same revision.
            const path = `${baseOf(ref)}/${slot}-${revision}-${Date.now()}.${ext}`;
            await files.copyIn(uri, path);
            return path;
        },

        remove(ref: DraftRef): Promise<void> {
            return serial(draftKey(ref), async () => {
                const base = baseOf(ref);
                await files.remove(`${base}.json`);
                await files.remove(`${base}.json.tmp`);
                await files.remove(base);
                saved.delete(draftKey(ref));
            });
        },

        photoUri: (relative: string): string => files.uri(relative),
        photoExists: (relative: string): boolean => files.exists(relative),
    };
}
