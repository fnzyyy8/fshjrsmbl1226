import {useState} from 'react';
import {View} from 'react-native';

import {Text} from '@/components/ui/text';
import {VStack} from '@/components/ui/vstack';
import {draftStore} from '@/domains/drafts';
import {needsUnlock, signaturePending} from '@/domains/drafts/dependents';
import {resolveConflict} from '@/domains/drafts/merge';
import {draftSync, removeDraft} from '@/domains/drafts/sync-runner';
import {type Conflict, type DraftStep, draftKey, type FormDraft} from '@/domains/drafts/types';
import {Notice, WorkButton} from '@/domains/work/components/parts';
import {startOver, stepOf} from '@/domains/work/record';
import {moduleName} from '@/domains/work/use-module-record';
import {confirmDialog} from '@/lib/dialog';
import {offlineQueue, type QueueItem} from '@/lib/offline-queue';

/** Both versions of one field, side by side. */
function Difference({conflict}: { conflict: Conflict }) {
    return (
        <View className="gap-1 border-b border-slate-100 py-2">
            <Text size="sm" className="font-semibold text-slate-900">{conflict.label}</Text>
            <View className="flex-row gap-3">
                {([['Di HP ini', conflict.local], ['Di server', conflict.server]] as const).map(([where, value]) => (
                    <View key={where} className="flex-1">
                        <Text size="xs" className="text-slate-500">{where}</Text>
                        <Text className="text-slate-900">{value || '(kosong)'}</Text>
                    </View>
                ))}
            </View>
        </View>
    );
}

/** Why a draft cannot be sent, and what the worker can do about it. Nothing is overwritten before an answer. */
export function ProblemCard({draft, items, onFix, onDeleted}: {
    draft: FormDraft,
    /** The account's outbox. */
    items: QueueItem[],
    onFix: (step: DraftStep, key: string) => void,
    onDeleted: () => void,
}) {
    const [busy, setBusy] = useState(false);
    const key = draftKey(draft);
    const name = moduleName(draft.module);
    const {problem} = draft;
    const waiting = signaturePending(items, key);

    /** Unsent signatures are only on this phone: a Super Admin could not cancel them. */
    async function dropSignatures(question: string, confirm: string): Promise<boolean> {
        if (!waiting) return true;
        if (!(await confirmDialog('Tanda tangan dihapus?', question, confirm))) return false;
        await offlineQueue.removeDependents(key);
        return true;
    }

    async function act(task: () => Promise<void>) {
        setBusy(true);
        try {
            await task();
        } finally {
            setBusy(false);
        }
    }

    const update = (change: (d: FormDraft) => FormDraft) => draftStore.getState().update(key, change);
    const send = () => void draftSync.run({key});

    const choose = (choice: 'local' | 'server') => act(async () => {
        if (choice === 'server' && !(await dropSignatures(
            `Tanda tangan pelanggan untuk ${name} dihapus dan harus diulang.`, 'Pakai data server'))) return;
        await update((d) => resolveConflict(d, choice));
        send();
    });

    const retry = () => act(async () => {
        await update(({problem: _tried, ...d}) => d);
        send();
    });

    const unlock = () => act(async () => {
        await dropSignatures(
            `Tanda tangan ${name} yang belum terkirim dihapus. Pelanggan harus menandatangani lagi setelah data diperbaiki.`,
            'Perbaiki data');
    });

    const recreate = () => act(async () => {
        await update(startOver);
        send();
    });

    const discard = () => act(async () => {
        const text = `Isian dan foto ${name} di HP ini dihapus dan tidak bisa dikembalikan.`
            + (waiting ? ' Tanda tangan pelanggan yang belum terkirim ikut dihapus.' : '');
        if (!(await confirmDialog('Hapus draft?', text, 'Hapus draft'))) return;
        await offlineQueue.removeDependents(key);
        await removeDraft(key);
        onDeleted();
    });

    if (needsUnlock(draft, items)) {
        return (
            <Notice tone="red" title={problem ? 'Data ditolak server' : 'Foto hilang dari HP'}
                    text={problem?.message ?? `Foto ${draft.lostPhotos?.join(', ')} tidak ditemukan di HP.`}>
                <Text size="sm" className="text-red-900">
                    Untuk memperbaiki, tanda tangan yang belum terkirim dihapus dan pelanggan menandatangani lagi.
                </Text>
                <VStack space="sm">
                    {problem && <WorkButton label="Coba lagi" busy={busy} onPress={() => void retry()}/>}
                    <WorkButton secondary label="Perbaiki data" busy={busy} onPress={() => void unlock()}/>
                </VStack>
            </Notice>
        );
    }
    if (!problem) return null;

    if (problem.kind === 'conflict') {
        return (
            <View className="gap-3 rounded-xl border border-amber-300 bg-white p-4">
                <Text bold className="text-slate-900">Data {name} sudah diubah dari tempat lain</Text>
                <Text size="sm" className="text-slate-600">
                    {problem.serverOnly
                        ? 'Data di server sudah ditandatangani dan terkunci, jadi hanya data server yang bisa dipakai.'
                        : 'Pilih data yang dipakai. Belum ada yang ditimpa.'}
                </Text>
                <View>{(problem.conflicts ?? []).map((c) => <Difference key={`${c.kind}:${c.key}`} conflict={c}/>)}</View>
                {!problem.serverOnly && (
                    <WorkButton label="Pakai data di HP ini" busy={busy} onPress={() => void choose('local')}/>
                )}
                <WorkButton secondary label="Pakai data server" busy={busy} onPress={() => void choose('server')}/>
            </View>
        );
    }

    if (problem.kind === 'missing') {
        return (
            <Notice tone="red" title={problem.message} text="Isian dan foto yang diambil di HP ini masih ada.">
                <VStack space="sm">
                    <WorkButton label="Buat ulang" busy={busy} onPress={() => void recreate()}/>
                    <WorkButton secondary label="Hapus draft" busy={busy} onPress={() => void discard()}/>
                </VStack>
            </Notice>
        );
    }

    const first = Object.keys(problem.fields ?? {})[0];
    return (
        <Notice tone="red" text={problem.message}
                title={problem.kind === 'forbidden' ? 'Tidak bisa dikirim' : 'Data ditolak server'}>
            {first && <WorkButton label="Buka isian yang ditolak" onPress={() => onFix(stepOf(draft.module, first), first)}/>}
            <WorkButton secondary label="Coba lagi" busy={busy} onPress={() => void retry()}/>
        </Notice>
    );
}
