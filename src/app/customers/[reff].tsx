import {useQueryClient} from '@tanstack/react-query';
import {router, useLocalSearchParams} from 'expo-router';
import {useState} from 'react';
import {ActivityIndicator, View} from 'react-native';
import {KeyboardAwareScrollView} from 'react-native-keyboard-controller';

import {Button, ButtonText} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Heading} from '@/components/ui/heading';
import {HStack} from '@/components/ui/hstack';
import {Input, InputField} from '@/components/ui/input';
import {Text} from '@/components/ui/text';
import {VStack} from '@/components/ui/vstack';
import {Brand} from '@/constants/brand';
import {deleteCustomer, rejectCustomer, validateCustomer} from '@/domains/customers/api';
import {customerKeys, useCustomer} from '@/domains/customers/queries';
import {JENIS_PELANGGAN, STATUS_LABEL} from '@/domains/customers/types';
import {confirmDialog, notify} from '@/lib/dialog';
import {can} from '@/lib/roles';
import {useAuth} from '@/stores/auth';

function Row({label, value}: { label: string; value?: string | null }) {
    return (
        <HStack className="justify-between gap-4 border-b border-slate-100 py-2">
            <Text size="sm" className="text-slate-500">{label}</Text>
            <Text size="sm" className="flex-1 text-right text-slate-900">{value || '-'}</Text>
        </HStack>
    );
}

/** Route: /customers/00123456. Customer data plus validate / reject / edit / delete. */
export default function CustomerDetailScreen() {
    const {reff} = useLocalSearchParams<{ reff: string }>();
    const user = useAuth((s) => s.user);
    const queryClient = useQueryClient();
    const {data: c, error, isPending} = useCustomer(reff ?? '');
    const [notes, setNotes] = useState('');
    const [busy, setBusy] = useState(false);

    if (isPending && !error) {
        return (
            <View className="flex-1 items-center justify-center">
                <ActivityIndicator color={Brand.navy}/>
            </View>
        );
    }
    if (!c) {
        return <Text className="m-6 text-center text-slate-600">{error?.message ?? 'Pelanggan tidak ditemukan.'}</Text>;
    }

    /** Runs a server action (needs a connection), then reloads the data. */
    async function run(action: () => Promise<{ message: string }>, after?: () => void) {
        setBusy(true);
        try {
            const res = await action();
            await queryClient.invalidateQueries({queryKey: customerKeys.all});
            await notify('Berhasil', res.message);
            after?.();
        } catch (e) {
            await notify('Gagal', e instanceof Error ? e.message : 'Terjadi kesalahan.');
        } finally {
            setBusy(false);
        }
    }

    async function onValidate() {
        if (!c || !(await confirmDialog('Validasi pelanggan?', `${c.reff_id_pelanggan} – ${c.nama_pelanggan}`, 'Validasi'))) return;
        await run(() => validateCustomer(c.reff_id_pelanggan, notes), () => setNotes(''));
    }

    async function onReject() {
        if (!c) return;
        if (!notes.trim()) {
            await notify('Alasan wajib diisi', 'Tulis alasan penolakan di kolom Catatan.');
            return;
        }
        if (!(await confirmDialog('Tolak pelanggan?', `${c.reff_id_pelanggan} – ${c.nama_pelanggan}`, 'Tolak'))) return;
        await run(() => rejectCustomer(c.reff_id_pelanggan, notes), () => setNotes(''));
    }

    async function onDelete() {
        if (!c) return;
        const ok = await confirmDialog(
            'Hapus pelanggan?',
            `${c.reff_id_pelanggan} – ${c.nama_pelanggan}\nData SK, SR, dan Gas In pelanggan ini ikut terhapus dan tidak bisa dikembalikan.`,
            'Hapus',
        );
        if (!ok) return;
        await run(() => deleteCustomer(c.reff_id_pelanggan), () => {
            if (router.canGoBack()) router.back();
            else router.replace('/page/customers');
        });
    }

    const jenis = JENIS_PELANGGAN.find((j) => j.value === c.jenis_pelanggan)?.label ?? c.jenis_pelanggan;
    const wilayah = [c.padukuhan, c.kelurahan, c.kecamatan, c.kota_kabupaten, c.provinsi].filter(Boolean).join(', ');
    const rtRw = [c.rt && `RT ${c.rt}`, c.rw && `RW ${c.rw}`].filter(Boolean).join(' / ');

    return (
        <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={{padding: 16}}>
            <VStack space="lg">
                <Card className="rounded-xl border border-slate-200 bg-white p-4">
                    <Heading size="md" className="text-slate-900">{c.nama_pelanggan}</Heading>
                    <Text size="sm" className="mt-1 text-slate-500">{c.reff_id_pelanggan}</Text>
                    <Text bold size="sm" className="mt-2 text-slate-700">
                        Status: {STATUS_LABEL[c.status] ?? c.status}
                    </Text>
                    {!!c.validation_notes && (
                        <Text size="sm" className="mt-1 text-slate-600">Catatan validasi: {c.validation_notes}</Text>
                    )}
                </Card>

                <Card className="rounded-xl border border-slate-200 bg-white p-4">
                    <Row label="No. Telepon" value={c.no_telepon}/>
                    <Row label="No. KTP" value={c.no_ktp}/>
                    <Row label="Email" value={c.email}/>
                    <Row label="Jenis" value={jenis}/>
                    <Row label="Alamat" value={c.alamat}/>
                    <Row label="RT / RW" value={rtRw}/>
                    <Row label="Wilayah" value={wilayah}/>
                    <Row label="Keterangan" value={c.keterangan}/>
                </Card>

                {can.manageCustomer(user) && c.status === 'pending' && (
                    <Card className="rounded-xl border border-slate-200 bg-white p-4">
                        <VStack space="md">
                            <Heading size="sm" className="text-slate-900">Validasi</Heading>
                            <Text size="sm" className="text-slate-500">
                                Catatan boleh kosong saat memvalidasi, wajib diisi saat menolak.
                            </Text>
                            <Input className="border-slate-300 bg-white dark:bg-white">
                                <InputField className="text-slate-900 placeholder:text-slate-400"
                                            placeholder="Catatan / alasan" value={notes} onChangeText={setNotes}
                                            multiline/>
                            </Input>
                            <HStack space="md">
                                <Button className="flex-1 rounded-xl bg-green-700" isDisabled={busy} onPress={onValidate}>
                                    <ButtonText className="text-white">Validasi</ButtonText>
                                </Button>
                                <Button className="flex-1 rounded-xl bg-red-700" isDisabled={busy} onPress={onReject}>
                                    <ButtonText className="text-white">Tolak</ButtonText>
                                </Button>
                            </HStack>
                        </VStack>
                    </Card>
                )}

                {can.manageCustomer(user) && (
                    <Button variant="outline" className="rounded-xl" isDisabled={busy}
                            onPress={() => router.push({pathname: '/customers/edit/[reff]', params: {reff: c.reff_id_pelanggan}})}>
                        <ButtonText className="text-slate-700">Edit Data</ButtonText>
                    </Button>
                )}
                {can.deleteCustomer(user) && (
                    <Button variant="outline" className="rounded-xl border-red-300" isDisabled={busy} onPress={onDelete}>
                        <ButtonText className="text-red-700">Hapus Pelanggan</ButtonText>
                    </Button>
                )}
            </VStack>
        </KeyboardAwareScrollView>
    );
}
