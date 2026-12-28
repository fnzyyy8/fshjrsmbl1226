import {Directory, File, Paths} from 'expo-file-system';
import {Platform} from 'react-native';

import type {DraftFiles} from '@/domains/drafts/storage';

/** The draft folder in the app's private storage (no permission needed, survives app updates). */
const ROOT = 'form-drafts';

const at = (path: string) => [Paths.document, ROOT, ...path.split('/')] as const;

function ensureParent(path: string): void {
    const dir = new Directory(...at(path.split('/').slice(0, -1).join('/')));
    if (!dir.exists) dir.create({idempotent: true, intermediates: true});
}

const phoneFiles: DraftFiles = {
    async list(path) {
        const dir = new Directory(...at(path));
        return dir.exists ? dir.list().map((entry) => entry.name) : [];
    },
    async read(path) {
        const file = new File(...at(path));
        return file.exists ? file.text() : null;
    },
    async write(path, text) {
        ensureParent(path);
        const file = new File(...at(path));
        if (!file.exists) file.create();
        await file.write(text);
    },
    async move(from, to) {
        await new File(...at(from)).move(new File(...at(to)));
    },
    async remove(path) {
        const file = new File(...at(path));
        if (file.exists) return file.delete();
        const dir = new Directory(...at(path));
        if (dir.exists) dir.delete();
    },
    async copyIn(uri, path) {
        const source = new File(uri);
        // A clear message instead of the native "FileSystemFile.copy has been rejected".
        if (!source.exists) throw new Error('File foto tidak ditemukan. Ambil ulang fotonya.');
        ensureParent(path);
        await source.copy(new File(...at(path)));
    },
    exists: (path) => new File(...at(path)).exists,
    uri: (path) => new File(...at(path)).uri,
};

/**
 * Folder of the older form flow, where photos waited until "Simpan Draft". Nothing reads it any more
 * (the outbox has its own copies): it goes, so customers' photos do not stay on the phone.
 */
export function removeOldPickedFiles(): void {
    if (Platform.OS === 'web') return;
    try {
        const dir = new Directory(Paths.document, 'picked-files');
        if (dir.exists) dir.delete();
    } catch {
        // Tried again at the next start.
    }
}

/** Web preview (development only): text in localStorage, photos stay at the URI they were picked from. */
const webKey = (path: string) => `jars.${ROOT}/${path}`;
const webPhotos = new Map<string, string>();

const webFiles: DraftFiles = {
    async list(path) {
        const prefix = webKey(`${path}/`);
        const names = Object.keys(globalThis.localStorage ?? {})
            .filter((key) => key.startsWith(prefix)).map((key) => key.slice(prefix.length).split('/')[0]);
        return [...new Set(names)];
    },
    read: async (path) => globalThis.localStorage?.getItem(webKey(path)) ?? null,
    write: async (path, text) => globalThis.localStorage?.setItem(webKey(path), text),
    async move(from, to) {
        const text = globalThis.localStorage?.getItem(webKey(from));
        if (text !== null && text !== undefined) globalThis.localStorage.setItem(webKey(to), text);
        globalThis.localStorage?.removeItem(webKey(from));
    },
    async remove(path) {
        globalThis.localStorage?.removeItem(webKey(path));
        webPhotos.delete(path);
    },
    async copyIn(uri, path) {
        webPhotos.set(path, uri);
    },
    exists: (path) => webPhotos.has(path),
    uri: (path) => webPhotos.get(path) ?? '',
};

export const expoFiles: DraftFiles = Platform.OS === 'web' ? webFiles : phoneFiles;
