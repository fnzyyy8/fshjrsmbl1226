import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import {FlashList} from '@shopify/flash-list';
import {useQueryClient} from '@tanstack/react-query';
import {router} from 'expo-router';
import {useState} from 'react';
import {ActivityIndicator, Pressable, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

import {ActionSheet, type SheetAction} from '@/components/action-sheet';
import {ListToolbar} from '@/components/list-toolbar';
import {Button, ButtonSpinner, ButtonText} from '@/components/ui/button';
import {Text} from '@/components/ui/text';
import {Brand} from '@/constants/brand';
import {openTaskPdf, signTasks} from '@/domains/tasks/api';
import {TaskCard} from '@/domains/tasks/components/task-card';
import {taskKeys, useTasks} from '@/domains/tasks/queries';
import type {OfficerTask} from '@/domains/tasks/types';
import {confirmDialog, notify} from '@/lib/dialog';
import {ensureOnline} from '@/lib/offline-sync';
import {useAuth} from '@/stores/auth';

type Tab = 'pending' | 'signed';

const TABS: { value: Tab, label: string }[] = [
    {value: 'pending', label: 'Belum Ditandatangani'},
    {value: 'signed', label: 'Sudah Ditandatangani'},
];

/** "Tugas Anda": BA documents whose customer signature this user collected, signed here in one tap. */
export function TaskList() {
    const queryClient = useQueryClient();
    const {token, user} = useAuth();
    const {data, error, isPending, isRefetching, refetch} = useTasks();
    const [tab, setTab] = useState<Tab>('pending');
    const [search, setSearch] = useState('');
    // Every pending document starts ticked (as on the web); this keeps the ones the user unticked.
    const [unticked, setUnticked] = useState<Set<number>>(new Set());
    const [sheet, setSheet] = useState<OfficerTask | null>(null);
    const [signing, setSigning] = useState(false);
    // The sign button sits at the bottom: keep it above the phone's navigation bar.
    const insets = useSafeAreaInsets();

    const tasks = data?.tasks ?? [];
    const pending = tasks.filter((t) => !t.officer_signed);
    const selectedIds = pending.filter((t) => !unticked.has(t.id)).map((t) => t.id);

    const q = search.trim().toLowerCase();
    const visible = (tab === 'pending' ? pending : tasks.filter((t) => t.officer_signed)).filter((t) =>
        !q || [t.reff_id_pelanggan, t.nama_pelanggan, t.ba_short_label, t.function_label]
            .some((v) => (v ?? '').toLowerCase().includes(q)));

    function toggle(id: number) {
        setUnticked((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id); else next.add(id);
            return next;
        });
    }

    async function sign(ids: number[]) {
        if (!ids.length || !(await ensureOnline('Tanda tangan dokumen'))) return;
        const ok = await confirmDialog(
            'Konfirmasi Tanda Tangan',
            `Bubuhkan tanda tangan Anda (${user?.name ?? ''}) pada ${ids.length} dokumen yang dipilih?`,
            'Ya, Tandatangani',
        );
        if (!ok) return;

        setSigning(true);
        try {
            const res = await signTasks(ids);
            queryClient.setQueryData(taskKeys.all, res.data);
            setUnticked(new Set());
            await notify('Berhasil', res.message ?? 'Dokumen berhasil ditandatangani.');
        } catch (e) {
            await notify('Gagal', e instanceof Error ? e.message : 'Terjadi kesalahan.');
        } finally {
            setSigning(false);
        }
    }

    async function openPdf(task: OfficerTask) {
        if (!token || !(await ensureOnline('Lihat dokumen'))) return;
        try {
            await openTaskPdf(task, token);
        } catch {
            await notify('Gagal membuka dokumen', 'Dokumen belum bisa dibuat. Pastikan template BA proyek sudah diatur, lalu coba lagi.');
        }
    }

    const actions: SheetAction[] = [];
    if (sheet) {
        const task = sheet;
        actions.push({label: 'Lihat Dokumen', tone: 'blue', onPress: () => openPdf(task)});
        if (!task.officer_signed) {
            actions.push({
                label: 'Tanda Tangani Dokumen Ini', tone: 'green', disabled: !data?.has_signature,
                onPress: () => sign([task.id]),
            });
        }
    }

    if (isPending && !error) {
        return (
            <View className="flex-1 items-center justify-center">
                <ActivityIndicator color={Brand.navy}/>
            </View>
        );
    }

    return (
        <View className="flex-1">
            <ListToolbar placeholder="Cari Reff ID / nama pelanggan" onSearch={setSearch}
                         filters={TABS} status={tab} onStatus={setTab} total={visible.length}/>

            {data && !data.has_signature && pending.length > 0 && (
                <View className="mx-4 mt-3 gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
                    <Text size="sm" className="text-amber-900">
                        Ada {pending.length} dokumen menunggu tanda tangan. Daftarkan tanda tangan Anda terlebih dahulu.
                    </Text>
                    <Pressable onPress={() => router.push('/profile-signature')}
                               accessibilityRole="link" className="self-start">
                        <Text size="sm" bold className="text-amber-800 underline">Daftarkan Tanda Tangan</Text>
                    </Pressable>
                </View>
            )}

            <FlashList data={visible}
                       keyExtractor={(t) => String(t.id)}
                       renderItem={({item}) => (
                           <TaskCard task={item}
                                     selected={!unticked.has(item.id)}
                                     onToggle={item.officer_signed ? undefined : () => toggle(item.id)}
                                     onPress={() => setSheet(item)}/>
                       )}
                       contentContainerStyle={{padding: 16, paddingBottom: 96}}
                       keyboardShouldPersistTaps="handled"
                       refreshing={isRefetching}
                       onRefresh={refetch}
                       ListEmptyComponent={
                           <Text className="mt-10 text-center text-slate-500">
                               {error?.message ?? (q ? 'Tidak ada data yang cocok.'
                                   : tab === 'pending' ? 'Semua dokumen sudah ditandatangani.'
                                       : 'Belum ada dokumen yang Anda tandatangani.')}
                           </Text>
                       }
            />

            {tab === 'pending' && pending.length > 0 && (
                <View className="border-t border-slate-200 bg-white p-4" style={{paddingBottom: insets.bottom + 16}}>
                    <Button className="h-11" style={{backgroundColor: Brand.navy}}
                            isDisabled={signing || !data?.has_signature || selectedIds.length === 0}
                            onPress={() => sign(selectedIds)}>
                        {signing ? <ButtonSpinner color="#fff"/> : (
                            <>
                                <FontAwesome6 name="signature" size={13} color="#fff"/>
                                <ButtonText>
                                    {selectedIds.length === pending.length
                                        ? `Tanda Tangani Semua (${selectedIds.length})`
                                        : `Tanda Tangani Terpilih (${selectedIds.length} dari ${pending.length})`}
                                </ButtonText>
                            </>
                        )}
                    </Button>
                </View>
            )}

            <ActionSheet visible={sheet !== null} actions={actions} onClose={() => setSheet(null)}
                         title={sheet ? `${sheet.ba_short_label} · ${sheet.nama_pelanggan}` : ''}/>
        </View>
    );
}
