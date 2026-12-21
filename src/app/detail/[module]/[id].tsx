import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import {router, Stack, useLocalSearchParams} from "expo-router";
import {ActivityIndicator, ScrollView, View} from "react-native";

import {Button, ButtonText} from "@/components/ui/button";
import {HStack} from "@/components/ui/hstack";
import {Text} from "@/components/ui/text";
import {VStack} from "@/components/ui/vstack";
import {Brand} from "@/constants/brand";
import {CustomerNameCard} from "@/domains/customers/components/customer-name-card";
import {MATERIAL_MODULES, type MaterialItem, type MaterialModule} from "@/domains/material/items";
import {MODULE_STATUS} from "@/domains/modules/components/module-card";
import {type ExtraField, INPUT_MODULES, type InputModule} from "@/domains/modules/config";
import {useModuleDetail} from "@/domains/modules/queries";
import {PHOTO_MODULES, type PhotoModule} from "@/domains/photos/slots";
import {ensureOnline} from "@/lib/offline-sync";
import {can} from "@/lib/roles";
import {useAuth} from "@/stores/auth";
import {useScreenPadding} from "@/lib/use-screen-padding";
import {isometricSourceLabel, photoSlotsFor} from "@/domains/modules/isometric";

/** photo_approvals.photo_status → text and colour. */
const PHOTO_STATUS: Record<string, { label: string, className: string }> = {
    draft: {label: 'Draft', className: 'text-slate-600'},
    tracer_pending: {label: 'Menunggu Tracer', className: 'text-amber-700'},
    tracer_rejected: {label: 'Ditolak Tracer', className: 'text-red-700'},
    tracer_approved: {label: 'Disetujui Tracer', className: 'text-blue-700'},
    cgp_pending: {label: 'Menunggu CGP', className: 'text-blue-700'},
    cgp_rejected: {label: 'Ditolak CGP', className: 'text-red-700'},
    cgp_approved: {label: 'Disetujui CGP', className: 'text-green-700'},
};

/** "2026-12-04" → "04/12/2026". */
function formatDate(date: string | null): string {
    if (!date) return '-';
    const [y, m, d] = date.split('-');
    return d && m && y ? `${d}/${m}/${y}` : date;
}

function Row({label, value}: { label: string, value?: string | number | null }) {
    return (
        <HStack className="justify-between gap-4 border-b border-slate-100 py-2">
            <Text size="sm" className="text-slate-500">{label}</Text>
            <Text size="sm" className="flex-1 text-right text-slate-900">
                {value === null || value === undefined || value === '' ? '-' : String(value)}
            </Text>
        </HStack>
    );
}

/** Route: /detail/sk/12. One SK / SR / Gas In: header, materials and photo review status. */
export default function ModuleDetailScreen() {
    const screenPadding = useScreenPadding();
    const {module: moduleKey, id} = useLocalSearchParams<{ module: string, id: string }>();
    const input = INPUT_MODULES[moduleKey as InputModule];
    const module = input ? moduleKey as InputModule : undefined;
    const user = useAuth((s) => s.user);
    const {data, error, isPending} = useModuleDetail(module, id);

    if (!input || !module) return <Text className="m-6 text-center text-slate-600">Modul tidak dikenali: {moduleKey}</Text>;
    if (isPending && !error) {
        return (
            <View className="flex-1 items-center justify-center">
                <ActivityIndicator color={Brand.navy}/>
            </View>
        );
    }
    if (!data) return <Text className="m-6 text-center text-slate-600">{error?.message ?? 'Data tidak ditemukan.'}</Text>;

    const name = input.title.replace('Tambah ', '');
    const status = MODULE_STATUS[data.module_status ?? ''] ?? {label: data.module_status ?? '-', className: 'bg-gray-100 text-gray-800'};
    const material = MATERIAL_MODULES[module as MaterialModule];
    const slots = PHOTO_MODULES[module as PhotoModule] ? photoSlotsFor(module as PhotoModule, data.isometric_source) : [];
    // Edit: accounts with this module (gas_in for "gas-in") while the status still allows it.
    const canEdit = can.editModule(user, module.replace('-', '_'), data.module_status);

    return (
        <ScrollView contentContainerStyle={screenPadding}>
            <Stack.Screen options={{title: `Detail ${name}`}}/>
            <VStack space="lg">
                <CustomerNameCard name={data.nama_pelanggan ?? ''} reff={data.reff_id_pelanggan}/>

                <View className="rounded-xl border border-slate-200 bg-white p-4">
                    <HStack className="mb-2 items-center justify-between">
                        <Text bold className="text-slate-900">Data {name}</Text>
                        <Text size="xs" className={`overflow-hidden rounded-full px-2 py-0.5 font-semibold ${status.className}`}>
                            {status.label}
                        </Text>
                    </HStack>
                    <Row label={input.dateLabel} value={formatDate(data.tanggal)}/>
                    {(input.extraFields as ExtraField[]).map((f) => (
                        <Row key={f.key} label={f.label} value={data.materials[f.key]}/>
                    ))}
                    {input.isometric && <Row label="Sumber Isometrik" value={isometricSourceLabel(data.isometric_source)}/>}
                    <Row label="Keterangan" value={data.notes}/>
                </View>

                {material && (
                    <View className="rounded-xl border border-slate-200 bg-white p-4">
                        <Text bold className="mb-2 text-slate-900">Material</Text>
                        {material.groups.flatMap((g): MaterialItem[] => [...g.items]).map((m) => {
                            const value = data.materials[m.key];
                            return <Row key={m.key} label={m.label}
                                        value={value === null || value === undefined ? null : `${value} ${m.unit}`}/>;
                        })}
                    </View>
                )}

                {!!data.conversion_items?.length && (
                    <View className="rounded-xl border border-slate-200 bg-white p-4">
                        <Text bold className="mb-2 text-slate-900">Alat Konversi</Text>
                        {data.conversion_items.map((item) => (
                            <Row key={item.kode} label={item.nama}
                                 value={item.jumlah === null ? null : `${item.jumlah} ${item.satuan}`}/>
                        ))}
                    </View>
                )}

                <View className="rounded-xl border border-slate-200 bg-white p-4">
                    <Text bold className="mb-2 text-slate-900">Dokumentasi</Text>
                    {slots.map((slot) => {
                        const photo = data.photos[slot.key];
                        const ps = PHOTO_STATUS[photo?.status ?? ''];
                        return (
                            <VStack key={slot.key} space="xs" className="border-b border-slate-100 py-2">
                                <HStack className="items-center justify-between gap-3">
                                    <HStack space="sm" className="flex-1 items-center">
                                        <FontAwesome6 name={photo ? 'circle-check' : 'circle'} size={14}
                                                      color={photo ? '#16a34a' : '#cbd5e1'}/>
                                        <Text size="sm" className="flex-1 text-slate-800">{slot.label}</Text>
                                    </HStack>
                                    <Text size="xs" className={ps?.className ?? 'text-slate-400'}>
                                        {photo ? (ps?.label ?? photo.status ?? 'Terunggah') : 'Belum ada'}
                                    </Text>
                                </HStack>
                                {!!photo?.rejection_reason && (
                                    <Text size="xs" className="ml-6 text-red-600">Alasan: {photo.rejection_reason}</Text>
                                )}
                            </VStack>
                        );
                    })}
                </View>

                {canEdit && (
                    <Button variant="outline" className="rounded-xl"
                            onPress={async () => {
                                if (await ensureOnline(`Edit ${name}`)) {
                                    router.push({pathname: '/edit/[module]/[id]', params: {module, id: String(data.id)}});
                                }
                            }}>
                        <ButtonText className="text-slate-700">Edit {name}</ButtonText>
                    </Button>
                )}
            </VStack>
        </ScrollView>
    );
}
