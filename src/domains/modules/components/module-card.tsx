import {Pressable, View} from "react-native";

import {CopyButton} from "@/components/copy-button";
import {HStack} from "@/components/ui/hstack";
import {Text} from "@/components/ui/text";
import type {ModuleListItem} from "@/domains/modules/types";

/** module_status => badge text and colours. */
export const MODULE_STATUS: Record<string, { label: string, className: string }> = {
    not_started: {label: 'Draft', className: 'bg-slate-100 text-slate-700'},
    draft: {label: 'Draft', className: 'bg-slate-100 text-slate-700'},
    ai_validation: {label: 'Validasi AI', className: 'bg-violet-100 text-violet-800'},
    tracer_review: {label: 'Review Tracer', className: 'bg-amber-100 text-amber-800'},
    cgp_review: {label: 'Review CGP', className: 'bg-blue-100 text-blue-800'},
    completed: {label: 'Selesai', className: 'bg-green-100 text-green-800'},
    rejected: {label: 'Ditolak', className: 'bg-red-100 text-red-800'},
};

/** "2026-12-04" => "04/12/2026". */
function formatDate(date: string | null): string {
    if (!date) return '-';
    const [y, m, d] = date.split('-');
    return d && m && y ? `${d}/${m}/${y}` : date;
}

type Props = { item: ModuleListItem, dateLabel: string, onPress?: () => void };

export function ModuleCard({item, dateLabel, onPress}: Props) {
    const status = MODULE_STATUS[item.module_status ?? ''] ?? {
        label: item.module_status ?? '-',
        className: 'bg-gray-100 text-gray-800',
    };
    const photosDone = item.photos_total > 0 && item.photos_uploaded >= item.photos_total;

    return (
        <Pressable onPress={onPress} disabled={!onPress}
                   className="mb-3 rounded-xl border border-slate-200 bg-white p-4 active:bg-slate-50">
            <HStack className="items-start justify-between gap-3">
                <Text bold className="flex-1 text-slate-900">{item.nama_pelanggan || '-'}</Text>
                <Text size="xs" className={`overflow-hidden rounded-full px-2 py-0.5 font-semibold ${status.className}`}>
                    {status.label}
                </Text>
            </HStack>
            <View className="mt-1 self-start">
                <CopyButton value={item.reff_id_pelanggan} label={item.reff_id_pelanggan}/>
            </View>
            {!!item.alamat && (
                <Text size="sm" numberOfLines={2} className="mt-2 text-slate-700">
                    {[item.alamat, item.kelurahan].filter(Boolean).join(', ')}
                </Text>
            )}
            <HStack className="mt-3 justify-between border-t border-slate-100 pt-2">
                <Text size="xs" className="text-slate-500">{dateLabel}: {formatDate(item.tanggal)}</Text>
                <Text size="xs" className={photosDone ? 'text-green-700' : 'text-slate-500'}>
                    Foto {item.photos_uploaded}/{item.photos_total}
                </Text>
            </HStack>
            {!!item.created_by && (
                <Text size="xs" className="mt-1 text-slate-400">Dibuat oleh {item.created_by}</Text>
            )}
        </Pressable>
    );
}
