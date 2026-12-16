import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import {FlashList} from "@shopify/flash-list";
import {useQueryClient} from "@tanstack/react-query";
import {useState} from "react";
import {router} from "expo-router";
import {ActivityIndicator, Pressable, StyleSheet, View} from "react-native";

import {ActionSheet, type SheetAction} from "@/components/action-sheet";
import {ListToolbar} from "@/components/list-toolbar";
import {Text} from "@/components/ui/text";
import {Brand} from "@/constants/brand";
import {moduleDeleteRequest} from "@/domains/modules/api";
import {inputModuleOf} from "@/domains/modules/config";
import {customerKeys} from "@/domains/customers/queries";
import {ModuleCard} from "@/domains/modules/components/module-card";
import {moduleKeys, useModuleList} from "@/domains/modules/queries";
import {MODULE_LISTS, type ModuleListItem, type ModuleListKey, type ModuleStatusFilter} from "@/domains/modules/types";
import {confirmDialog, notify} from "@/lib/dialog";
import {sendOnline} from "@/lib/offline-queue";
import {ensureOnline} from "@/lib/offline-sync";
import {can} from "@/lib/roles";
import {useRealtimeRefresh} from "@/lib/use-realtime-refresh";
import {useAuth} from "@/stores/auth";

const FILTERS: { value: ModuleStatusFilter, label: string }[] = [
    {value: '', label: 'Semua'},
    {value: 'draft', label: 'Draft'},
    {value: 'review', label: 'Review'},
    {value: 'rejected', label: 'Ditolak'},
    {value: 'completed', label: 'Selesai'},
];

/** SK / SR / Gas In list of the sidebar pages: search, status filter, live through Reverb. */
export function ModuleList({module}: { module: ModuleListKey }) {
    const config = MODULE_LISTS[module];
    const queryClient = useQueryClient();
    const [search, setSearch] = useState('');
    const [status, setStatus] = useState<ModuleStatusFilter>('');
    // "+" opens the shared create page (/create/sk, /create/sr, /create/gas-in); only for accounts with this module.
    const user = useAuth((s) => s.user);
    const createSlug = inputModuleOf(module);
    const canCreate = !!createSlug && (user?.modules ?? []).some((m) => m.key === module);
    // Card tapped: Detail (everyone) / Edit (accounts with this module) / Hapus (super admin, after the documentation is cancelled) in a bottom sheet.
    const canDelete = can.deleteModule(user);
    const [selected, setSelected] = useState<ModuleListItem | null>(null);
    const name = config.title.replace(' Form', '');

    async function remove(item: ModuleListItem) {
        const token = useAuth.getState().token;
        if (!createSlug || !token || !user) return;
        if (!(await ensureOnline(`Hapus ${name}`))) return;
        const ok = await confirmDialog(
            `Hapus ${name}?`,
            `${item.reff_id_pelanggan} – ${item.nama_pelanggan ?? ''}
Data ${name} terhapus dan tidak bisa dikembalikan. Foto/dokumennya harus sudah dibatalkan di web.`,
            'Hapus',
        );
        if (!ok) return;
        try {
            // Never queued: deleting needs the server now.
            await sendOnline(token, user.id, moduleDeleteRequest(createSlug, item.id, `${name} ${item.reff_id_pelanggan}`));
            await Promise.all([
                queryClient.invalidateQueries({queryKey: moduleKeys.all(module)}),
                queryClient.invalidateQueries({queryKey: customerKeys.all}),
            ]);
            await notify('Berhasil', `${name} dihapus.`);
        } catch (e) {
            await notify('Gagal menghapus', e instanceof Error ? e.message : 'Terjadi kesalahan.');
        }
    }

    const actions: SheetAction[] = [];
    if (selected && createSlug) {
        actions.push({
            label: `Detail ${name}`, tone: 'green',
            onPress: () => router.push({pathname: '/detail/[module]/[id]', params: {module: createSlug, id: String(selected.id)}}),
        });
        // Edit only while the status allows it (e.g. not in review for a field account).
        if (can.editModule(user, module, selected.module_status)) {
            actions.push({
                label: `Edit ${name}`, tone: 'amber',
                onPress: async () => {
                    if (await ensureOnline(`Edit ${name}`)) {
                        router.push({pathname: '/edit/[module]/[id]', params: {module: createSlug, id: String(selected.id)}});
                    }
                },
            });
        }
        if (canDelete) actions.push({label: `Hapus ${name}`, tone: 'red', onPress: () => remove(selected)});
    }

    const {data, error, isPending, isRefetching, refetch, fetchNextPage, hasNextPage, isFetchingNextPage} =
        useModuleList(module, search, status);

    // Someone saved, reviewed or deleted data of this module (web or another phone): reload.
    useRealtimeRefresh(config.channel, 'module.changed', () =>
        queryClient.invalidateQueries({queryKey: moduleKeys.all(module)}),
    );

    const items = data?.pages.flatMap((page) => page.data) ?? [];
    const total = data?.pages[0]?.total;

    return (
        <View className="flex-1">
            <ListToolbar placeholder="Cari Reff ID atau nama" onSearch={setSearch}
                         filters={FILTERS} status={status} onStatus={setStatus} total={total}/>

            {isPending && !error ? (
                <View className="flex-1 items-center justify-center">
                    <ActivityIndicator/>
                </View>
            ) : (
                <FlashList
                    data={items}
                    keyExtractor={(item) => String(item.id)}
                    renderItem={({item}) => (
                        <ModuleCard item={item} dateLabel={config.dateLabel}
                                    onPress={() => setSelected(item)}/>
                    )}
                    contentContainerStyle={{padding: 16, paddingBottom: 96}}
                    keyboardShouldPersistTaps="handled"
                    refreshing={isRefetching && !isFetchingNextPage}
                    onRefresh={refetch}
                    onEndReached={() => {
                        if (hasNextPage && !isFetchingNextPage) fetchNextPage();
                    }}
                    onEndReachedThreshold={0.5}
                    ListFooterComponent={isFetchingNextPage ? <ActivityIndicator className="my-4"/> : null}
                    ListEmptyComponent={
                        <Text className="mt-10 text-center text-slate-500">
                            {error?.message ?? (search || status ? 'Tidak ada data yang cocok.' : 'Belum ada data.')}
                        </Text>
                    }
                />
            )}

            <ActionSheet visible={selected !== null} actions={actions} onClose={() => setSelected(null)}
                         title={selected ? `${selected.nama_pelanggan ?? '-'} · ${selected.reff_id_pelanggan}` : ''}/>

            {canCreate && (
                <Pressable style={styles.fab} accessibilityLabel={`Tambah ${config.title}`}
                           onPress={() => router.push({pathname: '/create/[module]', params: {module: createSlug}})}>
                    <FontAwesome6 name="plus" size={20} color={Brand.white}/>
                </Pressable>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    fab: {
        position: 'absolute',
        right: 24,
        bottom: 24,
        width: 56,
        height: 56,
        borderRadius: 28,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: Brand.navy,
        elevation: 6,
        shadowColor: '#000',
        shadowOpacity: 0.2,
        shadowRadius: 6,
        shadowOffset: {width: 0, height: 3},
    },
});
