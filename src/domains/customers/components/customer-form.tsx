import {useQueryClient} from '@tanstack/react-query';
import {router} from 'expo-router';
import {useEffect, useMemo, useState} from 'react';
import {useForm, useWatch} from 'react-hook-form';
import {KeyboardAwareScrollView} from 'react-native-keyboard-controller';

import {FormSelectField, type SelectOption} from '@/components/form-select-field';
import {FormTextField} from '@/components/form-text-field';
import {Button, ButtonText} from '@/components/ui/button';
import {Heading} from '@/components/ui/heading';
import {HStack} from '@/components/ui/hstack';
import {Text} from '@/components/ui/text';
import {VStack} from '@/components/ui/vstack';
import {Brand} from '@/constants/brand';
import {customerKeys, useProjectRegions} from '@/domains/customers/queries';
import {JENIS_PELANGGAN, type CustomerFormValues} from '@/domains/customers/types';
import {useProjects} from '@/domains/projects/queries';
import {notify} from '@/lib/dialog';
import {applyApiErrors} from '@/lib/form';
import {sendOnline, sendOrQueue, type NewQueueItem} from '@/lib/offline-queue';
import {useAuth} from '@/stores/auth';
import {useScreenPadding} from '@/lib/use-screen-padding';

export const emptyCustomerForm: CustomerFormValues = {
    project_id: '',
    reff_id_pelanggan: '',
    nama_pelanggan: '',
    alamat: '',
    no_telepon: '',
    no_ktp: '',
    email: '',
    provinsi: '',
    kota_kabupaten: '',
    kecamatan: '',
    kelurahan: '',
    padukuhan: '',
    rt: '',
    rw: '',
    jenis_pelanggan: 'pengembangan',
    keterangan: '',
};

// Same rules as CalonPelangganController (store/update), so most mistakes show before sending.
const required = (message: string) => ({
    validate: (v: unknown) => (typeof v === 'string' && v.trim() !== '') || message,
});
const pattern = (regex: RegExp, message: string, isRequired = false) => ({
    validate: (v: unknown) => {
        const text = typeof v === 'string' ? v.trim() : '';
        if (text === '') return !isRequired || 'Wajib diisi';
        return regex.test(text) || message;
    },
});
const rules = {
    // Lower case is fine: normalizeReffId() sends it in upper case, as the server wants /^[A-Z0-9]+$/.
    reff: pattern(/^[A-Za-z0-9]+$/, 'Hanya huruf dan angka, tanpa spasi', true),
    phone: pattern(/^[0-9+\-\s]+$/, 'Hanya angka, spasi, + dan -', true),
    ktp: pattern(/^[0-9]+$/, 'Hanya angka'),
    email: pattern(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Format email tidak valid'),
};

const toOptions = (values: string[]): SelectOption[] => values.sort().map((v) => ({label: v, value: v}));

type Props = {
    defaultValues: CustomerFormValues;
    toRequest: (values: CustomerFormValues) => NewQueueItem;
    successMessage: string;
    /** Edit: the reff id is the customer's key and stays as it is. */
    lockReffId?: boolean;
    /** Instead of sending: hand the request over (the "gagal kirim" page puts it back in the queue). */
    onSave?: (request: NewQueueItem) => Promise<void>;
    /** Server messages to show under the fields from the start (a queued item that failed). */
    serverErrors?: Record<string, string[]>;
};

/**
 * "Tambah / Edit Calon Pelanggan". Regions are picked from the project's coverage areas,
 * so a customer cannot be placed outside the project (the server checks this too).
 * Saves through the offline queue: without signal it is kept on the phone and sent later.
 */
export function CustomerForm({defaultValues, toRequest, successMessage, lockReffId = false, onSave, serverErrors}: Props) {
    const screenPadding = useScreenPadding();
    const {token, user} = useAuth();
    const queryClient = useQueryClient();
    const form = useForm<CustomerFormValues>({defaultValues});
    const [formError, setFormError] = useState<string | null>(null);

    const {data: fetchedProjects = []} = useProjects();
    // Offline cold start before /projects is cached: fall back to projects embedded in the auth user payload.
    const projects = useMemo(
        () =>
            fetchedProjects.length > 0
                ? fetchedProjects
                : (user?.projects ?? []).map((p) => ({
                      id: p.id,
                      nama_proyek: p.nama_proyek,
                      kode_proyek: null,
                      nomor_spk: null,
                      tanggal_mulai: null,
                      tanggal_selesai: null,
                  })),
        [fetchedProjects, user?.projects],
    );
    const [projectId, provinsi, kota, kecamatan, kelurahan] = useWatch({
        control: form.control,
        name: ['project_id', 'provinsi', 'kota_kabupaten', 'kecamatan', 'kelurahan'],
    });
    const {data: regions} = useProjectRegions(projectId ? Number(projectId) : null);

    useEffect(() => {
        for (const [field, messages] of Object.entries(serverErrors ?? {})) {
            form.setError(field as keyof CustomerFormValues, {type: 'server', message: messages[0]});
        }
    }, [serverErrors, form]);

    // Only one project: choose it for the user (the web does the same).
    useEffect(() => {
        if (!form.getValues('project_id') && projects.length === 1) {
            form.setValue('project_id', String(projects[0].id));
        }
    }, [projects, form]);

    const tree = regions?.tree ?? {};
    const hasTree = Object.keys(tree).length > 0;
    const kelurahanTree = tree[provinsi]?.[kota]?.[kecamatan] ?? {};
    const options = {
        provinsi: toOptions(Object.keys(tree)),
        kota: toOptions(Object.keys(tree[provinsi] ?? {})),
        kecamatan: toOptions(Object.keys(tree[provinsi]?.[kota] ?? {})),
        kelurahan: toOptions(Object.keys(kelurahanTree)),
        padukuhan: toOptions([...(kelurahanTree[kelurahan] ?? [])]),
    };
    const showPadukuhan = !!regions?.has_padukuhan_detail;

    /** A changed parent region makes the regions below it invalid. */
    function clearBelow(fields: (keyof CustomerFormValues)[]) {
        fields.forEach((f) => form.setValue(f, ''));
    }

    async function onSubmit(values: CustomerFormValues) {
        if (!token || !user) return;
        setFormError(null);

        try {
            const request = toRequest(values);
            if (onSave) {
                await onSave(request);
                return;
            }
            // Only a new customer may wait in the offline queue; an edit needs the server now.
            const result = request.method === 'POST'
                ? await sendOrQueue(token, user.id, request)
                : {queued: false as const, data: await sendOnline(token, user.id, request)};

            if (result.queued) {
                await notify('Tersimpan di HP', 'Tidak ada sinyal. Data disimpan di HP dan dikirim otomatis saat online.');
            } else {
                await queryClient.invalidateQueries({queryKey: customerKeys.all});
                await notify('Berhasil', successMessage);
            }
            if (router.canGoBack()) router.back();
            else router.replace('/customers');
        } catch (e) {
            // 422: messages under the matching fields (e.g. kelurahan outside the project's areas).
            setFormError(applyApiErrors(e, form.setError));
        }
    }

    const region = (name: 'provinsi' | 'kota_kabupaten' | 'kecamatan' | 'kelurahan' | 'padukuhan', label: string,
                    opts: SelectOption[], clears: (keyof CustomerFormValues)[], isRequired: boolean) =>
        hasTree ? (
            <FormSelectField control={form.control} name={name} label={label} options={opts}
                             isDisabled={opts.length === 0} onPicked={() => clearBelow(clears)}
                             rules={isRequired ? required(`${label.replace(' *', '')} wajib dipilih`) : undefined}/>
        ) : (
            <FormTextField control={form.control} name={name} label={label}
                           // Server limits: 120 for kelurahan / padukuhan, 100 for the others.
                           maxLength={name === 'kelurahan' || name === 'padukuhan' ? 120 : 100}
                           rules={isRequired ? required(`${label.replace(' *', '')} wajib diisi`) : undefined}/>
        );

    return (
        <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={screenPadding}>
            <VStack space="lg">
                <FormSelectField control={form.control} name="project_id" label="Proyek *"
                                 placeholder="Pilih proyek"
                                 options={projects.map((p) => ({
                                     value: String(p.id),
                                     label: p.kode_proyek ? `${p.kode_proyek} – ${p.nama_proyek}` : p.nama_proyek,
                                 }))}
                                 onPicked={() => clearBelow(['provinsi', 'kota_kabupaten', 'kecamatan', 'kelurahan', 'padukuhan'])}
                                 rules={required('Proyek wajib dipilih')}/>

                <FormTextField control={form.control} name="reff_id_pelanggan" label="Reff ID Pelanggan *"
                               placeholder="mis. 00123456" autoCapitalize="characters" rules={rules.reff} maxLength={50}
                               editable={!lockReffId}/>
                <FormTextField control={form.control} name="nama_pelanggan" label="Nama Pelanggan *"
                               rules={required('Nama pelanggan wajib diisi')} maxLength={255}/>
                <FormTextField control={form.control} name="no_telepon" label="No. Telepon *"
                               placeholder="mis. 0812 3456 7890" keyboardType="phone-pad" rules={rules.phone}
                               maxLength={20}/>
                <FormTextField control={form.control} name="no_ktp" label="No. KTP" keyboardType="number-pad"
                               rules={rules.ktp} maxLength={20}/>
                <FormTextField control={form.control} name="email" label="Email" keyboardType="email-address"
                               autoCapitalize="none" rules={rules.email} maxLength={255}/>
                <FormSelectField control={form.control} name="jenis_pelanggan" label="Jenis Pelanggan"
                                 options={JENIS_PELANGGAN}/>

                <Heading size="sm" className="mt-2 text-slate-900">Alamat</Heading>
                {!!projectId && !hasTree && (
                    <Text size="sm" className="text-slate-500">Proyek ini belum punya daftar wilayah: isi manual.</Text>
                )}
                <FormTextField control={form.control} name="alamat" label="Alamat *" multiline
                               rules={required('Alamat wajib diisi')} maxLength={1000}/>
                <HStack space="md">
                    <VStack className="flex-1">
                        <FormTextField control={form.control} name="rt" label="RT" keyboardType="number-pad"
                                       maxLength={10}/>
                    </VStack>
                    <VStack className="flex-1">
                        <FormTextField control={form.control} name="rw" label="RW" keyboardType="number-pad"
                                       maxLength={10}/>
                    </VStack>
                </HStack>
                {region('provinsi', 'Provinsi *', options.provinsi,
                    ['kota_kabupaten', 'kecamatan', 'kelurahan', 'padukuhan'], true)}
                {region('kota_kabupaten', 'Kota/Kabupaten *', options.kota, ['kecamatan', 'kelurahan', 'padukuhan'], true)}
                {region('kecamatan', 'Kecamatan *', options.kecamatan, ['kelurahan', 'padukuhan'], true)}
                {region('kelurahan', 'Kelurahan *', options.kelurahan, ['padukuhan'], true)}
                {showPadukuhan && region('padukuhan', 'Padukuhan', options.padukuhan, [], false)}

                <FormTextField control={form.control} name="keterangan" label="Keterangan" multiline maxLength={500}/>

                {!!formError && <Text className="text-red-600">{formError}</Text>}

                <Button size="lg" className="mt-2 rounded-xl" style={{backgroundColor: Brand.navy}}
                        isDisabled={form.formState.isSubmitting}
                        onPress={() => form.handleSubmit(onSubmit)()}>
                    <ButtonText className="text-white">
                        {form.formState.isSubmitting ? 'Menyimpan...' : 'Simpan'}
                    </ButtonText>
                </Button>
            </VStack>
        </KeyboardAwareScrollView>
    );
}
