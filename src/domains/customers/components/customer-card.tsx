import {Pressable, View} from 'react-native';

import {CopyButton} from "@/components/copy-button";
import {HStack} from "@/components/ui/hstack";
import {Text} from "@/components/ui/text";
import type {CustomerListItem} from "@/domains/customers/types";
import type {TabStatus} from "@/domains/work/status";

/** calon_pelanggan.status => badge text and colours (same badge as the SK / SR / Gas In cards). */
const STATUS: Record<string, { label: string, className: string }> = {
    pending: {label: 'Pending', className: 'bg-blue-100 text-blue-800'},
    lanjut: {label: 'Lanjut', className: 'bg-green-100 text-green-800'},
    in_progress: {label: 'Proses', className: 'bg-amber-100 text-amber-800'},
    batal: {label: 'Batal', className: 'bg-red-100 text-red-800'},
};

/** progress_status => step the customer is at. */
const PROGRESS: Record<string, string> = {
    validasi: 'Validasi',
    sk: 'SK',
    sr: 'SR',
    gas_in: 'Gas In',
    done: 'Selesai',
    batal: 'Batal',
};

/** Same colours as the tabs of the work screen. */
const CHIP: Record<TabStatus, string> = {
    'Belum diisi': 'bg-slate-100 text-slate-600',
    'Draft': 'bg-amber-100 text-amber-800',
    'Tunggu sinyal': 'bg-amber-100 text-amber-800',
    'Lengkap': 'bg-emerald-100 text-emerald-800',
    'Terkirim': 'bg-emerald-100 text-emerald-800',
    'Ditolak': 'bg-red-100 text-red-800',
};

type Props = {
    customer: CustomerListItem; onPress?: () => void;
    /** SK / SR / Gas In, with what is on this phone. */
    chips: { label: string, status: TabStatus }[];
}

export function CustomerCard({customer, onPress, chips}: Props) {
    const area = [customer.padukuhan, customer.kelurahan].filter(Boolean).join(', ');
    const status = STATUS[customer.status] ?? {label: customer.status, className: 'bg-gray-100 text-gray-800'};
    const progress = customer.progress_status ? PROGRESS[customer.progress_status] ?? customer.progress_status : '-';

    return (
        <Pressable onPress={onPress}
                   className="mb-3 rounded-xl border border-slate-200 bg-white p-4 active:bg-slate-50">
            <HStack className="items-start justify-between gap-3">
                <Text bold className="flex-1 text-slate-900">{customer.nama_pelanggan || '-'}</Text>
                <Text size="xs" className={`overflow-hidden rounded-full px-2 py-0.5 font-semibold ${status.className}`}>
                    {status.label}
                </Text>
            </HStack>
            <View className="mt-1 self-start">
                <CopyButton value={customer.reff_id_pelanggan} label={customer.reff_id_pelanggan}/>
            </View>
            {!!customer.alamat && (
                <Text size="sm" numberOfLines={2} className="mt-2 text-slate-700">
                    {[customer.alamat, area].filter(Boolean).join(', ')}
                </Text>
            )}
            <View className="mt-3 flex-row flex-wrap gap-2">
                {chips.map((c) => (
                    <Text key={c.label} size="xs" className={`overflow-hidden rounded-full px-2 py-0.5 font-semibold ${CHIP[c.status]}`}>
                        {c.label}: {c.status}
                    </Text>
                ))}
            </View>
            <HStack className="mt-3 justify-between border-t border-slate-100 pt-2">
                <Text size="xs" className="text-slate-500">Progres: {progress}</Text>
            </HStack>
        </Pressable>
    );
}
