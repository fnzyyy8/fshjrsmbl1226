import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import {Pressable, View} from 'react-native';

import {HStack} from '@/components/ui/hstack';
import {Text} from '@/components/ui/text';
import {Brand} from '@/constants/brand';
import type {OfficerTask} from '@/domains/tasks/types';

type Props = {
    task: OfficerTask;
    /** Pending documents only: ticked = signed by the next "Tanda Tangani". */
    selected?: boolean;
    onToggle?: () => void;
    onPress: () => void;
};

/** One BA document: tick box (pending), customer, BA type and dates; same style as the project card. */
export function TaskCard({task, selected, onToggle, onPress}: Props) {
    const signedLine = task.officer_signed
        ? `Ditandatangani ${task.officer_signed_at_formatted ?? ''}`
        : `TTD pelanggan ${task.customer_signed_at_formatted ?? '-'}`;

    return (
        <Pressable onPress={onPress}
                   className="mb-3 rounded-xl border border-slate-200 bg-white p-4 active:bg-slate-50">
            <HStack className="items-start gap-3">
                {onToggle && (
                    <Pressable onPress={onToggle} hitSlop={10} accessibilityRole="checkbox"
                               accessibilityState={{checked: !!selected}} className="pt-0.5">
                        <FontAwesome6 name={selected ? 'square-check' : 'square'} size={20}
                                      color={selected ? Brand.navy : '#94a3b8'}/>
                    </Pressable>
                )}
                <View className="flex-1">
                    <HStack className="items-start justify-between gap-3">
                        <Text bold className="flex-1 text-slate-900">{task.nama_pelanggan}</Text>
                        <Text size="xs"
                              className="overflow-hidden rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                            {task.ba_short_label}
                        </Text>
                    </HStack>
                    <Text size="sm" className="text-slate-500">{task.reff_id_pelanggan} · {task.function_label}</Text>
                    <HStack space="xs" className="mt-2 items-center">
                        <FontAwesome6 name={task.officer_signed ? 'circle-check' : 'clock'} size={11}
                                      color={task.officer_signed ? Brand.green : '#d97706'}/>
                        <Text size="xs" className={task.officer_signed ? 'text-emerald-700' : 'text-amber-700'}>
                            {signedLine}
                        </Text>
                    </HStack>
                </View>
            </HStack>
        </Pressable>
    );
}
