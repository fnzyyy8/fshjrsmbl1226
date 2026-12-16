import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import {router} from 'expo-router';
import {ActivityIndicator, Pressable, View} from 'react-native';

import {Card} from '@/components/ui/card';
import {Heading} from '@/components/ui/heading';
import {HStack} from '@/components/ui/hstack';
import {Text} from '@/components/ui/text';
import {baSignaturePath} from '@/domains/ba-signatures/api';
import {readyInOutbox} from '@/domains/ba-signatures/outbox-readiness';
import {useBaStatuses} from '@/domains/ba-signatures/queries';
import type {BaStatus} from '@/domains/ba-signatures/types';
import {useQueueItems} from '@/lib/offline-queue';
import {useAuth} from '@/stores/auth';

type Chip = { label: string, className: string };

function chipOf(status: BaStatus, queued: boolean, ready: boolean): Chip {
    if (status.signed && status.is_officer_signable && !status.officer_signed) {
        return {label: 'Menunggu TTD petugas', className: 'bg-violet-100 text-violet-700'};
    }
    if (status.signed) return {label: 'Sudah TTD', className: 'bg-emerald-100 text-emerald-700'};
    if (queued) return {label: 'Menunggu terkirim', className: 'bg-sky-100 text-sky-700'};
    if (!ready) return {label: 'Belum siap', className: 'bg-slate-100 text-slate-500'};
    return {label: 'Belum TTD', className: 'bg-amber-100 text-amber-700'};
}

type Props = {
    reff: string;
    /** Only the BA of these modules ('sk', 'sr', 'gas_in'), e.g. in the SK / SR / Gas In flow. */
    modules?: string[];
};

/** BA signatures of a customer (detail page, module flow): status per BA, tap one to sign (also offline). */
export function BaSignatureCard({reff, modules}: Props) {
    const {data, error, isPending} = useBaStatuses(reff);
    // Root-stack page: outside <OfflineSyncProvider>, so the outbox is read directly.
    const userId = useAuth((s) => s.user?.id);
    const queued = useQueueItems().filter((i) => i.userId === userId);

    const statuses = Object.values(data?.signatures ?? {})
        .filter((s) => !modules || modules.includes(s.module));
    // The account may sign no BA at all (e.g. customer inputer): no card.
    if (!isPending && !error && statuses.length === 0) return null;

    return (
        <Card className="rounded-xl border border-slate-200 bg-white p-4">
            <Heading size="sm" className="mb-1 text-slate-900">Tanda Tangan BA</Heading>
            {isPending && !error && <ActivityIndicator className="my-3"/>}
            {!data && error && (
                <Text size="sm" className="py-2 text-slate-500">
                    {error.message}. Buka halaman ini sekali saat online, atau simpan pelanggan di Data Offline.
                </Text>
            )}
            {statuses.map((status) => {
                const waiting = queued.some(
                    (i) => i.method === 'POST' && i.path === baSignaturePath(reff, status.ba_type));
                // Ready by the server, or by SK / SR / Gas In data + photos still in the outbox.
                const fromOutbox = !status.can_preview_and_sign
                    && readyInOutbox(queued, reff, status.ba_type, status.module);
                const ready = status.can_preview_and_sign || fromOutbox;
                const chip = chipOf(status, waiting, ready);
                const canSign = ready && !status.signed && !waiting;
                const note = status.signed
                    ? `${status.signer_name ?? '-'} · ${status.signed_at_formatted ?? ''}`
                    + (status.officer_signed ? `\nPetugas: ${status.officer_signer_name ?? '-'} · ${status.officer_signed_at_formatted ?? ''}` : '')
                    : fromOutbox ? 'Data dan foto masih di HP: tanda tangan atas pratinjau, dicek ulang saat terkirim.'
                        : !ready ? status.blocked_reason : null;

                return (
                    <Pressable key={status.ba_type} disabled={!canSign}
                               onPress={() => router.push({
                                   pathname: '/signatures/[reff]/[baType]',
                                   params: {reff, baType: status.ba_type},
                               })}
                               className="flex-row items-center justify-between gap-3 border-b border-slate-100 py-3 active:bg-slate-50">
                        <View className="flex-1">
                            <Text size="sm" className="font-semibold text-slate-800">{status.short_label}</Text>
                            {!!note && <Text size="xs" className="text-slate-500">{note}</Text>}
                        </View>
                        <HStack space="sm" className="items-center">
                            <Text size="xs" className={`overflow-hidden rounded-full px-2 py-0.5 font-semibold ${chip.className}`}>
                                {chip.label}
                            </Text>
                            {canSign && <FontAwesome6 name="chevron-right" size={12} color="#94a3b8"/>}
                        </HStack>
                    </Pressable>
                );
            })}
        </Card>
    );
}
