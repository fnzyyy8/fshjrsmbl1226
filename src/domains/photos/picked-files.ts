import {Directory, File, Paths} from 'expo-file-system';
import {Platform} from 'react-native';

/**
 * Photos and PDFs picked on the Dokumentasi page are copied here at once, before the flow goes on.
 * Their first location is temporary: react-native-view-shot deletes its stamped photos
 * ("ReactNative-snapshot-image…") every time the app reloads (Metro, an OTA update), and the OS may
 * clear the cache. A file gone by Simpan Draft could neither be uploaded nor copied into the outbox
 * ("FileSystemFile.copy has been rejected").
 */
const FOLDER = 'picked-files';

/** Older copies are left over from a flow that was never saved. */
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function folder(): Directory {
    const dir = new Directory(Paths.document, FOLDER);
    dir.create({idempotent: true, intermediates: true});
    return dir;
}

/** Copies a picked file into the app's own folder; answers the copy's URI. */
export async function keepPickedFile(uri: string): Promise<string> {
    if (Platform.OS === 'web') return uri;
    const source = new File(uri);
    if (!source.exists) {
        throw new Error('File foto tidak ditemukan. Ambil ulang fotonya.');
    }
    const ext = source.extension || '.jpg';
    const target = new File(folder(), `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
    await source.copy(target);
    return target.uri;
}

/** Removes kept copies older than a week (flows left without saving). Never throws. */
export function clearOldPickedFiles(): void {
    if (Platform.OS === 'web') return;
    try {
        const now = Date.now();
        for (const entry of folder().list()) {
            if (entry instanceof File && now - (entry.lastModified ?? now) > MAX_AGE_MS) entry.delete();
        }
    } catch {
        // Cleanup only: a file in use or already gone is fine.
    }
}
