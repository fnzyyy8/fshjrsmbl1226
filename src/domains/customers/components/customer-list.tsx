import {FlashList} from "@shopify/flash-list";
import {useQueryClient} from "@tanstack/react-query";
import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import {router} from "expo-router";
import {useState} from "react";
import {ActivityIndicator, Pressable, StyleSheet, View} from "react-native";

import {ListToolbar} from "@/components/list-toolbar";
import {Text} from "@/components/ui/text";
import {Brand} from "@/constants/brand";

import {CustomerCard} from "@/domains/customers/components/customer-card";
import {customerKeys, useCustomers} from "@/domains/customers/queries";
import {can} from "@/lib/roles";
import {useRealtimeRefresh} from "@/lib/use-realtime-refresh";
import {useAuth} from "@/stores/auth";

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
    const {data, error, isPending, isRefetching, refetch, fetchNextPage, hasNextPage, isFetchingNextPage} =
        useCustomers(search, status);

    // Another user changed a customer: reload the list.
    useRealtimeRefresh('customers', 'customers.changed', () =>
        queryClient.invalidateQueries({queryKey: customerKeys.all}),
    );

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
                       <CustomerCard customer={item}
                                     onPress={() => router.push({pathname: '/customers/[reff]', params: {reff: item.reff_id_pelanggan}})}/>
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
