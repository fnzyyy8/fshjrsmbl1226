import {FlashList} from "@shopify/flash-list";
import {useQueryClient} from "@tanstack/react-query";
import {useState} from "react";
import {ActivityIndicator, View} from "react-native";

import {ListToolbar} from "@/components/list-toolbar";
import {Text} from "@/components/ui/text";
import {ModuleCard} from "@/domains/modules/components/module-card";
import {moduleKeys, useModuleList} from "@/domains/modules/queries";
import {MODULE_LISTS, type ModuleListKey, type ModuleStatusFilter} from "@/domains/modules/types";
import {useRealtimeRefresh} from "@/lib/use-realtime-refresh";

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
                    renderItem={({item}) => <ModuleCard item={item} dateLabel={config.dateLabel}/>}
                    contentContainerStyle={{padding: 16, paddingBottom: 48}}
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
        </View>
    );
}
