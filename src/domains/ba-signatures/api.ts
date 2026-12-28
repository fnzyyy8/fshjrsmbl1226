import {Directory, File, FileMode, Paths} from 'expo-file-system';

import type {BaStatusList} from '@/domains/ba-signatures/types';
import type {NewQueueItem} from '@/lib/offline-queue';
import {API_BASE_URL, apiRequest} from '@/services/api';

/** The signed-in token is attached by the axios client in src/services/api.ts. */
export async function fetchBaStatuses(reff: string, signal?: AbortSignal) {
    const res = await apiRequest<{ success: boolean } & BaStatusList>(`/signatures/${encodeURIComponent(reff)}`, {signal});

    return {customer: res.customer, signatures: res.signatures};
}

export type BaSignatureValues = {
    reff: string;
    baType: string;
    shortLabel: string;
    signerName: string;
    /** "data:image/svg+xml;base64,..." from the signature pad; the server turns it into a PNG. */
    signature: string;
    /** When the customer signed, so a signature sent later from the outbox keeps its real time. */
    signedAt: string;
    /** The customer read the offline preview, not the official BA: recorded on the server. */
    onPreview?: boolean;
    /** draftKey() of the form the document shows: the signature waits until that form is sent. */
    dependsOn?: string;
};

/** POST /signatures/{reff}/{baType}: send with sendOrQueue(), so it waits on the phone without signal. */
export function signBaRequest(values: BaSignatureValues): NewQueueItem {
    return {
        label: `TTD ${values.shortLabel} ${values.reff} – ${values.signerName}`,
        method: 'POST',
        path: baSignaturePath(values.reff, values.baType),
        fields: {
            signature: values.signature,
            signer_name: values.signerName,
            signer_role: 'pelanggan',
            signed_at: values.signedAt,
            ...(values.onPreview ? {signed_on_preview: '1'} : {}),
        },
        files: [],
        ...(values.dependsOn ? {dependsOn: values.dependsOn} : {}),
    };
}

/** API path of a BA's signature; also used to find it in the outbox. */
export function baSignaturePath(reff: string, baType: string): string {
    return `/signatures/${encodeURIComponent(reff)}/${baType}`;
}

/*
 * BA PDFs kept on the phone, so the customer can read the document before signing without signal.
 * They are made by the server (Word template), so they are downloaded while online:
 * when the customer is saved for offline use, and every time the sign page opens online.
 */

const safeReff = (reff: string) => reff.replace(/[^A-Za-z0-9_-]/g, '_');

function pdfFolder(): Directory {
    const folder = new Directory(Paths.document, 'ba-pdf');
    if (!folder.exists) folder.create({intermediates: true});
    return folder;
}

function pdfFile(reff: string, baType: string): File {
    return new File(pdfFolder(), `${reff.replace(/[^A-Za-z0-9_-]/g, '_')}_${baType}.pdf`);
}

/** The PDF saved on the phone, or null. */
export function cachedBaPdf(reff: string, baType: string): File | null {
    const file = pdfFile(reff, baType);
    return file.exists && file.size > 0 ? file : null;
}

/**
 * True when the file begins with "%PDF-". Read through a file handle: Blob methods such as
 * file.slice().text() throw on React Native ("Creating blobs from 'ArrayBuffer' ... not supported").
 */
export function startsWithPdfHeader(file: File): boolean {
    const handle = file.open(FileMode.ReadOnly);
    try {
        return String.fromCharCode(...handle.readBytesSync(5)) === '%PDF-';
    } finally {
        handle.close();
    }
}

/**
 * Downloads the BA PDF. Kept (replacing the saved one) only for a customer saved for offline use;
 * otherwise it goes to the cache, so personal data does not pile up on the phone.
 * Throws when the server cannot make it.
 */
export async function downloadBaPdf(reff: string, baType: string, token: string, keep = true): Promise<File> {
    const url = `${API_BASE_URL}/api/v1${baSignaturePath(reff, baType)}/preview`;
    const target = keep ? pdfFile(reff, baType) : new File(Paths.cache, `ba-view-${safeReff(reff)}_${baType}.pdf`);
    // Into a temporary file first: a failed download must not replace a good saved PDF.
    const temp = new File(Paths.cache, `ba-${Date.now()}.pdf`);
    let file: File;
    try {
        file = await File.downloadFileAsync(url, temp, {
            headers: {Authorization: `Bearer ${token}`, Accept: 'application/pdf'},
            idempotent: true,
        });
    } catch (e) {
        // downloadFileAsync rejects any non-2xx answer with its own text and drops the server's
        // message (e.g. 409 "Template BA SK ... belum diupload"): ask again as JSON to show it.
        await apiRequest(`${baSignaturePath(reff, baType)}/preview`, {token});
        throw e;
    }
    // An error answer is JSON, not a PDF: never keep it.
    if (!startsWithPdfHeader(file)) {
        file.delete();
        throw new Error('Dokumen belum bisa dibuat. Pastikan template BA proyek sudah diatur.');
    }
    if (target.exists) target.delete();
    file.move(target);
    return target;
}

/**
 * The customer's values for the BA placeholders, unformatted (GET /signatures/{reff}/ba-data),
 * and the template id per BA type: what the offline preview fills the base PDF with.
 */
export type BaData = {
    values: Record<string, string>;
    templates: Record<string, number>;
};

// Kept next to the customer's BA PDFs: the same personal data, removed with them.
function baDataFile(reff: string): File {
    return new File(pdfFolder(), `${reff.replace(/[^A-Za-z0-9_-]/g, '_')}_ba-data.json`);
}

/** Downloads and saves the customer's BA data on the phone. */
export async function saveBaData(reff: string): Promise<void> {
    const res = await apiRequest<{ success: boolean, data: BaData }>(`/signatures/${encodeURIComponent(reff)}/ba-data`);
    await baDataFile(reff).write(JSON.stringify(res.data));
}

/** The customer's BA data saved on the phone, or null. */
export async function readBaData(reff: string): Promise<BaData | null> {
    const file = baDataFile(reff);
    return file.exists ? JSON.parse(await file.text()) as BaData : null;
}

/**
 * Removes everything of a customer's BA on the phone (after its offline copy is deleted): saved
 * PDFs, BA data, and the previews / viewed PDFs in the cache.
 */
export function deleteCachedBaPdfs(reff: string): void {
    const prefix = `${safeReff(reff)}_`;
    for (const entry of pdfFolder().list()) {
        if (entry instanceof File && entry.name.startsWith(prefix)) entry.delete();
    }
    const cached = [`ba-preview-${safeReff(reff)}-`, `ba-view-${prefix}`];
    for (const entry of new Directory(Paths.cache).list()) {
        if (entry instanceof File && cached.some((p) => entry.name.startsWith(p))) entry.delete();
    }
}
