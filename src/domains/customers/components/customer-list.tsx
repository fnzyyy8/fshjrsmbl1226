import {FlashList} from "@shopify/flash-list";
import {useQueryClient} from "@tanstack/react-query";
import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import {router} from "expo-router";
import {useEffect, useState} from "react";
import {ActivityIndicator, Pressable, StyleSheet, View} from "react-native";

import {ActionSheet, type SheetAction} from "@/components/action-sheet";
import {ListToolbar} from "@/components/list-toolbar";
import {Text} from "@/components/ui/text";
import {Brand} from "@/constants/brand";

import {deleteCustomer, lookupCustomer} from "@/domains/customers/api";
import {CustomerCard} from "@/domains/customers/components/customer-card";
import {customerKeys, useCustomers} from "@/domains/customers/queries";
import type {CustomerListItem} from "@/domains/customers/types";
import {inputModuleOf} from "@/domains/modules/config";
import {listOfflineCustomers, OFFLINE_LIMIT_PER_ACCOUNT, saveOfflineCustomer} from "@/domains/offline-customers/storage";
import {confirmDialog, notify} from "@/lib/dialog";
import {ensureOnline} from "@/lib/offline-sync";
import {can} from "@/lib/roles";
import {useRealtimeRefresh} from "@/lib/use-realtime-refresh";
import {useAuth} from "@/stores/auth";

/** Module actions of the sheet: user module key, label, and the list field telling whether it exists. */
const MODULE_ACTIONS = [
    {key: 'sk', label: 'SK', field: 'sk_data'},
    {key: 'sr', label: 'SR', field: 'sr_data'},
    {key: 'gas_in', label: 'Gas In', field: 'gas_in_data'},
] as const;

/** Customer status filter (calon_pelanggan.status). */
const FILTERS = [
    {value: '', label: 'Semua'},
    {value: 'pending', label: 'Pending'},
    {value: 'lanjut', label: 'Lanjut'},
    {value: 'in_progress', label: 'Proses'},
    {value: 'batal', label: 'Batal'},
];

export function CustomerList() {
    const queryClient = useQueryClient();
    const user = useAuth((s) => s.user);
    const [search, setSearch] = useState('');
    const [status, setStatus] = useState('');
    // Card tapped: its actions show in a bottom sheet.
    const [selected, setSelected] = useState<CustomerListItem | null>(null);
    const {data, error, isPending, isRefetching, refetch, fetchNextPage, hasNextPage, isFetchingNextPage} =
        useCustomers(search, status);

    // Another user changed a customer: reload the list.
    useRealtimeRefresh('customers', 'customers.changed', () =>
        queryClient.invalidateQueries({queryKey: customerKeys.all}),
    );

    // Reff IDs this account saved on the phone: tells whether the offline limit is reached.
    const [offlineReffs, setOfflineReffs] = useState<string[]>([]);
    useEffect(() => {
        if (!selected || !user) return;
        listOfflineCustomers(user)
            .then((items) => setOfflineReffs(items.map((i) => i.customer.reff_id_pelanggan)))
            .catch(() => setOfflineReffs([]));
    }, [selected, user]);

    /** Deleting also removes the customer's SK / SR / Gas In data on the server (needs a connection). */
    async function remove(customer: CustomerListItem) {
        if (!(await ensureOnline('Hapus pelanggan'))) return;
        const ok = await confirmDialog(
            'Hapus pelanggan?',
            `${customer.reff_id_pelanggan} – ${customer.nama_pelanggan}\nData SK, SR, dan Gas In pelanggan ini ikut terhapus dan tidak bisa dikembalikan.`,
            'Hapus',
        );
        if (!ok) return;
        try {
            const res = await deleteCustomer(customer.reff_id_pelanggan);
            await queryClient.invalidateQueries({queryKey: customerKeys.all});
            await notify('Berhasil', res.message);
        } catch (e) {
            await notify('Gagal', e instanceof Error ? e.message : 'Terjadi kesalahan.');
        }
    }

    /** Saves the customer on the phone for 3 days (Data Offline); needs a connection to fetch its data. */
    async function saveOffline(reff: string) {
        if (!user || !(await ensureOnline('Simpan offline'))) return;
        try {
            const customer = await lookupCustomer(reff);
            await saveOfflineCustomer(user, customer);
            await notify('Berhasil', 'Tersimpan di HP selama 3 hari.');
        } catch (e) {
            await notify('Gagal', e instanceof Error ? e.message : 'Terjadi kesalahan.');
        }
    }

    const actions: SheetAction[] = [];
    if (selected) {
        const reff = selected.reff_id_pelanggan;
        actions.push({
            label: 'Detail Pelanggan', tone: 'green',
            onPress: () => router.push({pathname: '/customers/[reff]', params: {reff}}),
        });
        if (can.manageCustomer(user)) {
            actions.push({
                label: 'Edit Pelanggan', tone: 'blue',
                onPress: async () => {
                    if (await ensureOnline('Edit pelanggan')) router.push({pathname: '/customers/edit/[reff]', params: {reff}});
                },
            });
        }
        // "Buat SK" when the customer has no SK yet, "Edit SK" when it has one; only for the account's modules.
        const userModules = new Set((user?.modules ?? []).map((m) => m.key));
        for (const m of MODULE_ACTIONS) {
            const slug = inputModuleOf(m.key);
            if (!slug || !userModules.has(m.key)) continue;
            const record = selected[m.field];
            if (record) {
                // Edit only while the status allows it (e.g. not in review for a field account).
                if (!can.editModule(user, m.key, record.module_status)) continue;
                actions.push({
                    label: `Edit ${m.label}`, tone: 'amber',
                    onPress: async () => {
                        if (await ensureOnline(`Edit ${m.label}`)) {
                            router.push({pathname: '/edit/[module]/[id]', params: {module: slug, id: String(record.id)}});
                        }
                    },
                });
            } else {
                actions.push({
                    label: `Buat ${m.label}`, tone: 'amber',
                    onPress: () => router.push({pathname: '/create/[module]', params: {module: slug, reff}}),
                });
            }
        }
        if (can.deleteCustomer(user)) {
            const customer = selected;
            actions.push({label: 'Hapus Pelanggan', tone: 'red', onPress: () => remove(customer)});
        }
        // Last, below a line: grey when the account already holds the maximum (refreshing a saved one stays allowed).
        const alreadySaved = offlineReffs.includes(reff);
        const offlineFull = offlineReffs.length >= OFFLINE_LIMIT_PER_ACCOUNT && !alreadySaved;
        actions.push({
            label: 'Simpan offline', tone: 'blue', divider: true, disabled: offlineFull,
            onPress: () => saveOffline(reff),
        });
    }

    const items = data?.pages.flatMap((page) => page.data) ?? [];
    const total = data?.pages[0]?.total;

    return (
        <View className="flex-1">
            <ListToolbar placeholder="Cari Reff ID, nama, atau alamat" onSearch={setSearch}
                         filters={FILTERS} status={status} onStatus={setStatus} total={total}/>

            {isPending && !error ? (
                <View className="flex-1 items-center justify-center">
                    <ActivityIndicator/>
                </View>
            ) : (
        <FlashList data={items}
                   keyExtractor={(c) => c.reff_id_pelanggan}
                   renderItem={({item}) => (
                       <CustomerCard customer={item} onPress={() => setSelected(item)}/>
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
                           {error?.message ?? (search || status ? 'Tidak ada data yang cocok.' : 'Belum ada data pelanggan.')}
                       </Text>
                   }
        />
            )}

            <ActionSheet visible={selected !== null} actions={actions} onClose={() => setSelected(null)}
                         title={selected ? `${selected.nama_pelanggan} · ${selected.reff_id_pelanggan}` : ''}/>

            {can.createCustomer(user) && (
                <Pressable style={styles.fab} onPress={() => router.push('/customers/create')}>
                    <FontAwesome6 name="plus" size={20} color={Brand.white}/>
                </Pressable>
            )}
        </View>
    )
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
