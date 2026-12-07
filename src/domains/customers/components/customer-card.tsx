import {Pressable, Text, View} from 'react-native';
import type {CustomerListItem} from "@/domains/customers/types";

const statusClasses: Record<string, string> = {
    lanjut: 'bg-green-100 text-green-800',
    in_progress: 'bg-blue-100 text-blue-800',
    pending: 'bg-yellow-100 text-yellow-800',
    batal: 'bg-red-100 text-red-800',
}

type Props = {
    customer: CustomerListItem; onPress?: () => void;
}

export function CustomerCard({customer, onPress}: Props) {
    const area = [customer.padukuhan, customer.kelurahan].filter(Boolean).join(', ');
    const badge = statusClasses[customer.status] ?? 'bg-gray-100 text-gray-800';

    return (
        <Pressable onPress={onPress}
                   className="mb-3 rounded-xl border border-slate-200 bg-white p-4 active:bg-slate-50">
            <View className="flex-row items-start justify-between gap-3">
                <Text className="flex-1 text-base font-bold text-slate-900">
                    {customer.nama_pelanggan}
                </Text>
                <Text className={`overflow-hidden rounded-full px-2 py-0.5 text-xs font-semibold ${badge}`}>
                    {customer.status}
                </Text>
            </View>
            <Text className="mt-1 text-xs text-slate-500">
                {customer.reff_id_pelanggan}
            </Text>
            {!!customer.alamat && <Text numberOfLines={2} className="mt-2 text-sm text-slate-700">
                {customer.alamat}
            </Text>}
            {!!area && <Text className="mt-1 text-xs text-slate-500">
                {area}
            </Text>}
        </Pressable>
    )
}