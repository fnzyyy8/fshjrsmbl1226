import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import {useQueryClient} from '@tanstack/react-query';
import {router} from 'expo-router';
import {useState} from 'react';
import {Pressable} from 'react-native';

import {Button, ButtonSpinner, ButtonText} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Heading} from '@/components/ui/heading';
import {Text} from '@/components/ui/text';
import {VStack} from '@/components/ui/vstack';
import {Brand} from '@/constants/brand';
import {baKeys} from '@/domains/ba-signatures/queries';
import type {BaStatus} from '@/domains/ba-signatures/types';
import {customerKeys} from '@/domains/customers/queries';
import {draftSync} from '@/domains/drafts/sync-runner';
import {signTasks} from '@/domains/tasks/api';
import {taskKeys, useTasks} from '@/domains/tasks/queries';
import {notify} from '@/lib/dialog';
import {ensureOnline} from '@/lib/offline-sync';

type Props = {
    reff: string;
    /** BAs the customer signed that still wait for the officer (baSignaturesLeft().officer). */
    waiting: BaStatus[];
};

/**
 * Officer step: signs as "Pelaksana Tugas" / "Dibuat oleh" (same as Tugas Anda). The server uses the
 * saved signature of the account that made the data, whoever presses the button.
 */
export function OfficerSignatureCard({reff, waiting}: Props) {
    const queryClient = useQueryClient();
    const {data: tasks, isPending} = useTasks();
    const [signing, setSigning] = useState(false);

    if (waiting.length === 0) return null;

    // Tasks of this account for these BAs: only the officer who collected the customer signature has them.
    const mine = (tasks?.tasks ?? []).filter((t) => t.reff_id_pelanggan === reff && !t.officer_signed
        && waiting.some((s) => s.ba_type === t.ba_type));
    const notMine = waiting.filter((s) => !mine.some((t) => t.ba_type === s.ba_type));

    async function sign() {
        if (!(await ensureOnline('Tanda tangan petugas'))) return;
        setSigning(true);
        try {
            const res = await signTasks(mine.map((t) => t.id));
            queryClient.setQueryData(taskKeys.all, res.data);
            // The last signature sends the module to the tracer (server): its status changes too.
            await Promise.all([
                queryClient.invalidateQueries({queryKey: baKeys.customer(reff)}),
                queryClient.invalidateQueries({queryKey: ['modules']}),
                queryClient.invalidateQueries({queryKey: customerKeys.all}),
            ]);
            void draftSync.prune();
            await notify('Berhasil', res.message ?? 'Dokumen berhasil ditandatangani.');
        } catch (e) {
            await notify('Gagal tanda tangan', e instanceof Error ? e.message : 'Terjadi kesalahan.');
        } finally {
            setSigning(false);
        }
    }

    return (
        <Card className="rounded-xl border border-violet-200 bg-white p-4">
            <VStack space="sm">
                <Heading size="sm" className="text-slate-900">Tanda Tangan Petugas</Heading>
                <Text size="sm" className="text-slate-700">
                    Memakai tanda tangan petugas yang membuat data, untuk:
                </Text>
                {waiting.map((s) => (
                    <Text key={s.ba_type} size="sm" className="text-slate-700">
                        • {s.short_label} sebagai {s.officer_function_label}
                    </Text>
                ))}
                {isPending ? null : !tasks?.has_signature ? (
                    <VStack space="xs">
                        <Text size="sm" className="text-amber-800">
                            Akun Anda belum punya tanda tangan. Daftarkan dulu, lalu kembali ke halaman ini.
                        </Text>
                        <Pressable onPress={() => router.push('/profile-signature')} accessibilityRole="link"
                                   className="self-start">
                            <Text size="sm" bold className="text-amber-800 underline">Daftarkan Tanda Tangan</Text>
                        </Pressable>
                    </VStack>
                ) : mine.length > 0 ? (
                    <Button className="h-11 rounded-xl" style={{backgroundColor: Brand.navy}}
                            isDisabled={signing} onPress={sign}>
                        {signing ? <ButtonSpinner color="#fff"/> : (
                            <>
                                <FontAwesome6 name="signature" size={14} color="white"/>
                                <ButtonText>Tanda Tangani sebagai Petugas</ButtonText>
                            </>
                        )}
                    </Button>
                ) : null}
                {mine.length > 0 && (
                    <Text size="xs" className="text-slate-500">
                        Data otomatis terkirim ke tracer setelah semua dokumennya ditandatangani.
                    </Text>
                )}
                {!isPending && notMine.length > 0 && (
                    <Text size="xs" className="text-slate-500">
                        {notMine.map((s) => s.short_label).join(', ')}: ditandatangani dari akun petugas yang bersangkutan
                        (menu Tugas Anda).
                    </Text>
                )}
            </VStack>
        </Card>
    );
}
