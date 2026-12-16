import {useQueryClient} from '@tanstack/react-query';
import {router} from 'expo-router';
import {useState} from 'react';
import {useFieldArray, useForm, useWatch} from 'react-hook-form';
import {KeyboardAwareScrollView} from 'react-native-keyboard-controller';

import {FormDateField} from '@/components/form-date-field';
import {FormTextField} from '@/components/form-text-field';
import {Button, ButtonText} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Heading} from '@/components/ui/heading';
import {HStack} from '@/components/ui/hstack';
import {Text} from '@/components/ui/text';
import {VStack} from '@/components/ui/vstack';
import {Brand} from '@/constants/brand';
import {projectKeys} from '@/domains/projects/queries';
import type {ProjectFormValues, ProjectRegion} from '@/domains/projects/types';
import {notify} from '@/lib/dialog';
import {applyApiErrors} from '@/lib/form';
import {sendOrQueue, type NewQueueItem} from '@/lib/offline-queue';
import {useAuth} from '@/stores/auth';
import {useScreenPadding} from '@/lib/use-screen-padding';

export const emptyRegion: ProjectRegion = {provinsi: '', kota_kabupaten: '', kecamatan: '', kelurahan: '', padukuhan: ''};

export const emptyProjectForm: ProjectFormValues = {
    nama_proyek: '',
    kode_proyek: '',
    area: '',
    nomor_spk: '',
    tanggal_mulai: '',
    tanggal_selesai: '',
    regions: [emptyRegion],
};

// Rejects empty and spaces-only text (the built-in `required` rule accepts "   ").
const required = (message: string) => ({
    validate: (v: unknown) => (typeof v === 'string' && v.trim() !== '') || message,
});

type Props = {
    defaultValues: ProjectFormValues;
    /** Form values → API request (createProjectRequest / updateProjectRequest from ../api). */
    toRequest: (values: ProjectFormValues) => NewQueueItem;
    /** Shown after the server saved it, e.g. "Proyek berhasil ditambahkan." */
    successMessage: string;
    /** Project uses "detail padukuhan" (set on the web): show that field per area. */
    showPadukuhan?: boolean;
};

/**
 * The project form used by "Tambah Proyek" and "Edit Proyek".
 * Saves through the offline queue: without signal it is kept on the phone and sent automatically later.
 */
export function ProjectForm({defaultValues, toRequest, successMessage, showPadukuhan = false}: Props) {
    const screenPadding = useScreenPadding();
    const {token, user} = useAuth();
    const queryClient = useQueryClient();
    const form = useForm<ProjectFormValues>({defaultValues});
    const regions = useFieldArray({control: form.control, name: 'regions'});
    const tanggalMulai = useWatch({control: form.control, name: 'tanggal_mulai'});
    const [formError, setFormError] = useState<string | null>(null);

    // Same rule as the web: only the super admin manages projects (server checks it too).
    const canSave = !!user?.active_roles.includes('super_admin');

    async function onSubmit(values: ProjectFormValues) {
        if (!token || !user) return;
        setFormError(null);

        try {
            const result = await sendOrQueue(token, user.id, toRequest(values));

            if (result.queued) {
                await notify('Tersimpan di HP', 'Tidak ada sinyal. Data disimpan di HP dan dikirim otomatis saat online.');
            } else {
                await queryClient.invalidateQueries({queryKey: projectKeys.all});
                await notify('Berhasil', successMessage);
            }
            // Back to the list; opened directly (e.g. a web link) there is no screen to go back to.
            if (router.canGoBack()) router.back();
            else router.replace('/projects');
        } catch (e) {
            // 422: messages under the matching fields (e.g. regions.0.kelurahan); others in one line.
            setFormError(applyApiErrors(e, form.setError));
        }
    }

    // New area starts as a copy of the last one: areas usually share the province/city,
    // so only the kelurahan (and padukuhan) is left empty for the user to fill in.
    function addRegion() {
        const all = form.getValues('regions');
        const last = all[all.length - 1];
        regions.append(last ? {...last, kelurahan: '', padukuhan: ''} : emptyRegion);
    }

    const regionsError = form.formState.errors.regions;

    return (
        <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={screenPadding}>
            <VStack space="lg">
                {!canSave && (
                    <Text className="rounded-lg bg-amber-100 p-3 text-amber-900">
                        Hanya Super Admin yang dapat mengelola proyek.
                    </Text>
                )}

                <FormTextField control={form.control} name="nama_proyek" label="Nama Proyek *"
                               placeholder="mis. Jargas Bandung 2026" rules={required('Nama proyek wajib diisi')}/>
                <FormTextField control={form.control} name="kode_proyek" label="Kode Proyek *"
                               placeholder="mis. BDG-2026" autoCapitalize="characters"
                               rules={required('Kode proyek wajib diisi')}/>
                <FormTextField control={form.control} name="area" label="Area"
                               placeholder="mis. Sleman" maxLength={120}
                               hint="Tercetak di semua PDF BA. Kosong = kota/kabupaten pelanggan."/>
                <FormTextField control={form.control} name="nomor_spk" label="Nomor SPK"
                               placeholder="mis. 001/SPK/CGP-INT/2026"/>
                <FormDateField control={form.control} name="tanggal_mulai" label="Tanggal Mulai"/>
                <FormDateField control={form.control} name="tanggal_selesai" label="Tanggal Selesai"
                               minimumDate={tanggalMulai ? new Date(`${tanggalMulai}T00:00:00`) : undefined}
                               rules={{
                                   validate: (v, all) =>
                                       !v || !all.tanggal_mulai || v >= all.tanggal_mulai ||
                                       'Tanggal selesai tidak boleh sebelum tanggal mulai',
                               }}/>

                <Heading size="sm" className="mt-2 text-slate-900">Wilayah Cakupan *</Heading>
                {!!(regionsError?.message || regionsError?.root?.message) && (
                    <Text size="sm" className="text-red-600">
                        {regionsError?.message ?? regionsError?.root?.message}
                    </Text>
                )}

                {regions.fields.map((field, index) => (
                    <Card key={field.id} className="rounded-xl border border-slate-200 bg-white p-4">
                        <VStack space="md">
                            <HStack className="items-center justify-between">
                                <Text bold className="text-slate-700">Wilayah {index + 1}</Text>
                                {regions.fields.length > 1 && (
                                    <Button size="sm" variant="link" onPress={() => regions.remove(index)}>
                                        <ButtonText className="text-red-600">Hapus</ButtonText>
                                    </Button>
                                )}
                            </HStack>
                            <FormTextField control={form.control} name={`regions.${index}.provinsi`} label="Provinsi *"
                                           placeholder="mis. DI Yogyakarta" rules={required('Provinsi wajib diisi')}/>
                            <FormTextField control={form.control} name={`regions.${index}.kota_kabupaten`}
                                           label="Kota/Kabupaten *" placeholder="mis. Sleman"
                                           rules={required('Kota/Kabupaten wajib diisi')}/>
                            <FormTextField control={form.control} name={`regions.${index}.kecamatan`} label="Kecamatan *"
                                           placeholder="mis. Depok" rules={required('Kecamatan wajib diisi')}/>
                            <FormTextField control={form.control} name={`regions.${index}.kelurahan`} label="Kelurahan *"
                                           placeholder="mis. Caturtunggal" rules={required('Kelurahan wajib diisi')}/>
                            {showPadukuhan && (
                                <FormTextField control={form.control} name={`regions.${index}.padukuhan`}
                                               label="Padukuhan" placeholder="mis. Gejayan"/>
                            )}
                        </VStack>
                    </Card>
                ))}

                <Button variant="outline" className="rounded-xl" onPress={addRegion}>
                    <ButtonText className="text-slate-700">+ Tambah Wilayah</ButtonText>
                </Button>

                {!!formError && <Text className="text-red-600">{formError}</Text>}

                <Button size="lg" className="mt-2 rounded-xl" style={{backgroundColor: Brand.navy}}
                        isDisabled={!canSave || form.formState.isSubmitting}
                        onPress={() => form.handleSubmit(onSubmit)()}>
                    <ButtonText className="text-white">
                        {form.formState.isSubmitting ? 'Menyimpan...' : 'Simpan'}
                    </ButtonText>
                </Button>
            </VStack>
        </KeyboardAwareScrollView>
    );
}
