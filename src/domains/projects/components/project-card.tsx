import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import {Pressable, View} from "react-native";

import {HStack} from '@/components/ui/hstack';
import {Text} from '@/components/ui/text';
import type {Project} from "@/domains/projects/types";
import {format} from '@/helper/format';

type Props = {
    project: Project;
    onPress?: () => void;
};

/** One line of the card: icon, label, value (or "-"). */
function Info({icon, label, value}: { icon: keyof typeof FontAwesome6.glyphMap, label: string, value?: string | null }) {
    return (
        <HStack space="sm" className="items-center">
            <View className="w-4 items-center">
                <FontAwesome6 name={icon} size={12} color="#64748b"/>
            </View>
            <Text size="xs" className="w-14 text-slate-500">{label}</Text>
            <Text size="sm" numberOfLines={1} className="flex-1 text-slate-800">{value || '-'}</Text>
        </HStack>
    );
}

/** Project in the list: name and code on top, then area, SPK and period; same style as the customer card. */
export function ProjectCard({project, onPress}: Props) {
    const period = project.tanggal_mulai || project.tanggal_selesai
        ? `${format(project.tanggal_mulai)} – ${format(project.tanggal_selesai)}`
        : null;

    return (
        <Pressable onPress={onPress} disabled={!onPress}
                   className="mb-3 rounded-xl border border-slate-200 bg-white p-4 active:bg-slate-50">
            <HStack className="items-start justify-between gap-3">
                <Text bold className="flex-1 text-slate-900">{project.nama_proyek}</Text>
                {!!project.kode_proyek && (
                    <Text size="xs" className="overflow-hidden rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                        {project.kode_proyek}
                    </Text>
                )}
            </HStack>
            <View className="mt-3 gap-1.5 border-t border-slate-100 pt-3">
                <Info icon="location-dot" label="Area" value={project.area}/>
                <Info icon="file-contract" label="SPK" value={project.nomor_spk}/>
                <Info icon="calendar" label="Periode" value={period}/>
            </View>
        </Pressable>
    );
}
