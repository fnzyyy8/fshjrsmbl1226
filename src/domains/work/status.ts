import {canSend, isComplete, missingOf} from '@/domains/drafts/completeness';
import type {SaveState} from '@/domains/drafts/store';
import {type FormDraft, hasUnsent} from '@/domains/drafts/types';

/** Status texts of the work screen and the customer list. */

export type TabStatus = 'Belum diisi' | 'Draft' | 'Lengkap' | 'Tunggu sinyal' | 'Ditolak' | 'Terkirim';

const SENT = new Set(['tracer_review', 'cgp_review', 'completed']);

/** With the tracer or CGP, or finished. */
export function isSentStatus(status: string | null | undefined): boolean {
    return !!status && SENT.has(status);
}

export function tabStatus({draft, serverStatus, online}: {
    draft?: FormDraft,
    /** module_status; null = no record on the server, undefined = not known (offline). */
    serverStatus: string | null | undefined,
    online: boolean | null,
}): TabStatus {
    const status = serverStatus === undefined ? draft?.base?.moduleStatus : serverStatus;
    if (isSentStatus(status)) return 'Terkirim';
    if (status === 'rejected') return 'Ditolak';
    if (draft && isComplete(draft.module, draft)) {
        return hasUnsent(draft) && online === false ? 'Tunggu sinyal' : 'Lengkap';
    }
    return draft || status ? 'Draft' : 'Belum diisi';
}

function clock(iso: string | undefined): string {
    if (!iso) return '';
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return ` ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The line under the tabs: where the worker's input is right now. */
export function saveLine({draft, saveState, online, signaturesWaiting}: {
    draft?: FormDraft, saveState?: SaveState, online: boolean | null, signaturesWaiting: number,
}): string {
    if (!draft) return '';
    if (saveState === 'failed') return 'Gagal menyimpan di HP';
    if (saveState === 'saving') return 'Menyimpan...';
    if (draft.problem) return 'Tersimpan di HP · perlu diperiksa';

    const status = draft.base?.moduleStatus;
    if (hasUnsent(draft)) {
        const missing = missingOf(draft.module, draft).filter((m) => m.step !== 'photos').length;
        if (missing > 0) return `Tersimpan di HP · ${missing} isian wajib belum diisi`;
        // Sent or refused data goes out only with "Kirim perbaikan".
        if (isSentStatus(status) || status === 'rejected') return 'Perubahan tersimpan di HP · belum dikirim';
        return online === false && canSend(draft.module, draft)
            ? 'Tersimpan di HP · menunggu sinyal'
            : `Tersimpan di HP${clock(draft.savedAt)}`;
    }
    if (signaturesWaiting > 0) {
        return online === false ? 'Tersimpan di HP · menunggu sinyal' : `Tersimpan di HP${clock(draft.savedAt)}`;
    }
    return `Tersimpan di HP dan server${clock(draft.syncedAt)}`;
}

/** Text of the TTD tab: counts of documents. */
export function signTabText({ready, done, total}: { ready: number, done: number, total: number }): string {
    if (total > 0 && (done > 0 || ready === total)) return `${done} dari ${total}`;
    return ready > 0 ? `${ready} siap` : 'Di akhir';
}
