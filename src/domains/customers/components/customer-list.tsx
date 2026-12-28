import {FlashList} from "@shopify/flash-list";
import {useQueryClient} from "@tanstack/react-query";
import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import {router} from "expo-router";
import {useEffect, useMemo, useState} from "react";
import {ActivityIndicator, Pressable, StyleSheet, View} from "react-native";

import {ActionSheet, type SheetAction} from "@/components/action-sheet";
import {ListToolbar} from "@/components/list-toolbar";
import {Text} from "@/components/ui/text";
import {Brand} from "@/constants/brand";

import {prepareBaOffline} from "@/domains/ba-signatures/queries";
import {deleteCustomer, lookupCustomer} from "@/domains/customers/api";
import {CustomerCard} from "@/domains/customers/components/customer-card";
import {customerKeys, useCustomers} from "@/domains/customers/queries";
import type {CustomerListItem, CustomerLookup} from "@/domains/customers/types";
import {useDraftStore} from "@/domains/drafts";
import {readDraftCustomer} from "@/domains/drafts/customers";
import {signaturePending} from "@/domains/drafts/dependents";
import {removeDraft} from "@/domains/drafts/sync-runner";
import {draftKey, type FormDraft, hasUnsent} from "@/domains/drafts/types";
import {
    listOfflineCustomers,
    OFFLINE_LIMIT_PER_ACCOUNT,
    saveOfflineCustomer,
} from "@/domains/offline-customers/storage";
import {ContinueCard, GasInCard} from "@/domains/work/components/continue-card";
import {lastDraft, moduleChips, waitingForGasIn, WORK_MODULES} from "@/domains/work/customer-work";
import {confirmDialog, notify} from "@/lib/dialog";
import {useQueueItems} from "@/lib/offline-queue";
import {ensureOnline, useIsOnline} from "@/lib/offline-sync";
import {can} from "@/lib/roles";
import {useRealtimeRefresh} from "@/lib/use-realtime-refresh";
import {useAuth} from "@/stores/auth";

const NO_DRAFTS: Record<string, FormDraft> = {};

/** Customer status filter (calon_pelanggan.status). */
const FILTERS = [
    {value: '', label: 'Semua'},
    {value: 'pending', label: 'Pending'},
    {value: 'lanjut', label: 'Lanjut'},
    {value: 'in_progress', label: 'Proses'},
    {value: 'batal', label: 'Batal'},
];

/**
 * A customer kept on the phone (Data Offline, or with a draft) as a list item. The saved data has
 * only the module statuses, not their IDs: id 0 means "exists".
 */
function offlineListItem(c: CustomerLookup): CustomerListItem {
    const record = (status: string | null | undefined) => (status ? {id: 0, module_status: status} : undefined);
    return {
        reff_id_pelanggan: c.reff_id_pelanggan,
        nama_pelanggan: c.nama_pelanggan ?? '',
        alamat: c.alamat,
        padukuhan: c.padukuhan,
        kelurahan: c.kelurahan,
        status: c.status ?? '',
        progress_status: c.progress_status,
        sk_data: record(c.modules?.sk),
        sr_data: record(c.modules?.sr),
        gas_in_data: record(c.modules?.gas_in),
    };
}

/** Offline search: Reff ID, name or address contains the text; status as the filter chip. */
function matches(c: CustomerListItem, search: string, status: string): boolean {
    const text = search.trim().toLowerCase();
    const found = !text || [c.reff_id_pelanggan, c.nama_pelanggan, c.alamat ?? ''].some((v) => v.toLowerCase().includes(text));
    return found && (!status || c.status === status);
}

/**
 * Customer list with its actions (detail, edit, SK / SR / Gas In of the customer, simpan offline).
 * Without a connection it lists the customers this account has on the phone: Data Offline and drafts.
 */
export function CustomerList() {
    const queryClient = useQueryClient();
    const {user, token} = useAuth();
    const [search, setSearch] = useState('');
    const [status, setStatus] = useState('');
    // Card tapped: its actions show in a bottom sheet.
    const [selected, setSelected] = useState<CustomerListItem | null>(null);
    const {data, error, isPending, isRefetching, refetch, fetchNextPage, hasNextPage, isFetchingNextPage} =
        useCustomers(search, status);
    const online = useIsOnline();
    const offline = online === false;
    const allDrafts = useDraftStore((s) => user && s.userId === user.id ? s.drafts : NO_DRAFTS);
    const drafts = useMemo(() => Object.values(allDrafts), [allDrafts]);
    const queue = useQueueItems();

    // Customers on the phone: the list while offline (reloaded when the connection drops).
    const [saved, setSaved] = useState<CustomerLookup[]>([]);
    const draftReffs = [...new Set(drafts.map((d) => d.reff))].sort().join(',');
    useEffect(() => {
        if (!offline || !user) return;
        let cancelled = false;
        void Promise.all([
            listOfflineCustomers(user).catch(() => []),
            Promise.all(draftReffs.split(',').filter(Boolean).map((reff) => readDraftCustomer(user.id, reff))),
        ]).then(([kept, withDraft]) => {
            if (cancelled) return;
            const found = [...withDraft.filter((c) => c !== null), ...kept.map((k) => k.customer)];
            // One entry per customer: with a draft and in Data Offline is still one.
            setSaved([...new Map(found.map((c) => [c.reff_id_pelanggan, c])).values()]);
        });
        return () => {
            cancelled = true;
        };
    }, [offline, user, draftReffs]);
    const offlineItems = useMemo(
        () => saved.map((s) => offlineListItem(s)).filter((c) => matches(c, search, status)),
        [saved, search, status],
    );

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
            // BA documents and statuses too, so the customer can sign without signal.
            if (token) await prepareBaOffline(reff, token).catch(() => undefined);
            await notify('Berhasil', 'Tersimpan di HP selama 3 hari.');
        } catch (e) {
            await notify('Gagal', e instanceof Error ? e.message : 'Terjadi kesalahan.');
        }
    }

    /** Throws the form on this phone away; what the server has stays. */
    async function discardDraft(draft: FormDraft, label: string) {
        const lost = hasUnsent(draft) ? 'Isian dan foto yang belum terkirim ke server akan hilang.'
            : 'Semua isiannya sudah ada di server.';
        if (await confirmDialog(`Hapus draft ${label}?`, `${draft.reff}\n${lost}`, 'Hapus draft')) await removeDraft(draftKey(draft));
    }

    const userModules = (user?.modules ?? []).map((m) => m.key);
    const actions: SheetAction[] = [];
    if (selected) {
        const reff = selected.reff_id_pelanggan;
        // The forms come first: they are what a field worker opens this sheet for.
        for (const m of WORK_MODULES.filter((w) => userModules.includes(w.key))) {
            actions.push({
                label: m.label, tone: 'amber',
                onPress: () => router.push({pathname: '/work/[reff]', params: {reff, tab: m.module}}),
            });
        }
        actions.push({
            label: 'Detail Pelanggan', tone: 'green',
            onPress: async () => {
                if (await ensureOnline('Detail pelanggan')) router.push({pathname: '/customers/[reff]', params: {reff}});
            },
        });
        if (can.manageCustomer(user)) {
            actions.push({
                label: 'Edit Pelanggan', tone: 'blue',
                onPress: async () => {
                    if (await ensureOnline('Edit pelanggan')) router.push({pathname: '/customers/edit/[reff]', params: {reff}});
                },
            });
        }
        for (const m of WORK_MODULES.filter((w) => userModules.includes(w.key))) {
            const draft = drafts.find((d) => d.reff === reff && d.module === m.module);
            // An unsent signature belongs to it: the work screen explains what to do then.
            if (!draft || signaturePending(queue, draftKey(draft))) continue;
            actions.push({label: `Hapus draft ${m.label} di HP`, tone: 'red', onPress: () => discardDraft(draft, m.label)});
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

    const items = offline ? offlineItems : data?.pages.flatMap((page) => page.data) ?? [];
    const total = offline ? offlineItems.length : data?.pages[0]?.total;
    // Shortcuts to go on with, not while searching.
    const toContinue = search || status || !user ? null : lastDraft(drafts, user.id);
    const gasIn = search || status ? null
        : waitingForGasIn(items.filter((c) => !drafts.some((d) => d.reff === c.reff_id_pelanggan)), userModules);
    const header = toContinue || gasIn ? (
        <View className="mb-4 gap-3">
            {toContinue && <ContinueCard draft={toContinue}/>}
            {gasIn && <GasInCard customer={gasIn}/>}
        </View>
    ) : null;
    const loading = !offline && isPending && !error;
    const emptyText = offline
        ? (saved.length ? 'Tidak ada data yang cocok.' : 'Belum ada pelanggan yang tersimpan di HP.')
        : error?.message ?? (search || status ? 'Tidak ada data yang cocok.' : 'Belum ada data pelanggan.');

    return (
        <View className="flex-1">
            <ListToolbar placeholder="Cari Reff ID, nama, atau alamat" onSearch={setSearch}
                         filters={FILTERS} status={status} onStatus={setStatus} total={total}/>

            {offline && (
                <View className="mx-4 mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                    <Text className="text-sm text-amber-800">
                        Tidak ada jaringan: menampilkan pelanggan yang tersimpan di HP ini.
                    </Text>
                </View>
            )}

            {loading ? (
                <View className="flex-1 items-center justify-center">
                    <ActivityIndicator/>
                </View>
            ) : (
        <FlashList data={items}
                   keyExtractor={(c) => c.reff_id_pelanggan}
                   renderItem={({item}) => (
                       <CustomerCard customer={item} onPress={() => setSelected(item)}
                                     chips={moduleChips(item, drafts, online)}/>
                   )}
                   extraData={`${online}${drafts.map((d) => d.revision + d.syncedRevision).join()}`}
                   ListHeaderComponent={header}
                   contentContainerStyle={{padding: 16, paddingBottom: 96}}
                   keyboardShouldPersistTaps="handled"
                   refreshing={!offline && isRefetching && !isFetchingNextPage}
                   onRefresh={offline ? undefined : refetch}
                   onEndReached={() => {
                       if (!offline && hasNextPage && !isFetchingNextPage) fetchNextPage();
                   }}
                   onEndReachedThreshold={0.5}
                   ListFooterComponent={isFetchingNextPage ? <ActivityIndicator className="my-4"/> : null}
                   ListEmptyComponent={
                       <Text className="mt-10 text-center text-slate-500">{emptyText}</Text>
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
