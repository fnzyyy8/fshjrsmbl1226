import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import {useQueryClient} from '@tanstack/react-query';
import {router, Stack, useLocalSearchParams} from 'expo-router';
import {useEffect, useRef, useState} from 'react';
import {BackHandler, ScrollView} from 'react-native';

import {Button, ButtonText} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {HStack} from '@/components/ui/hstack';
import {Text} from '@/components/ui/text';
import {VStack} from '@/components/ui/vstack';
import {Brand} from '@/constants/brand';
import {baSignaturesLeft} from '@/domains/ba-signatures/completion';
import {BaSignatureCard} from '@/domains/ba-signatures/components/ba-signature-card';
import {OfficerSignatureCard} from '@/domains/ba-signatures/components/officer-signature-card';
import {baKeys, useBaStatuses} from '@/domains/ba-signatures/queries';
import {CustomerNameCard} from '@/domains/customers/components/customer-name-card';
import {customerKeys} from '@/domains/customers/queries';
import {moduleFieldsFromParams, moduleLabel, moduleSubmitRequest} from '@/domains/modules/api';
import {INPUT_MODULES, type InputModule} from '@/domains/modules/config';
import {useModuleDetail} from '@/domains/modules/queries';
import {newSaveProgress, type PickedFile, saveModule} from '@/domains/modules/save-module';
import {notify} from '@/lib/dialog';
import {sendOnline} from '@/lib/offline-queue';
import {ensureOnline} from '@/lib/offline-sync';
import {useScreenPadding} from '@/lib/use-screen-padding';
import {ApiError} from '@/services/api';
import {useAuth} from '@/stores/auth';

/** offline: the data waits in the outbox (no signal). submitted: Kirim Data done. */
type Saved = { offline: boolean, submitted: boolean, recordId?: string | number };

/** The first field message of a validation answer, else the error's own message. */
function errorMessage(e: unknown): string {
    const fieldMessage = e instanceof ApiError ? Object.values(e.errors)[0]?.[0] : undefined;
    return fieldMessage ?? (e instanceof Error ? e.message : 'Terjadi kesalahan.');
}

/**
 * Route: /ba-step/{sk|sr|gas-in}, the last page of the create / edit flow. Nothing is saved before
 * it. The order is fixed:
 * 1. Simpan Draft saves the data, materials and the photos picked on Dokumentasi (route params,
 *    `files` as JSON); the photos stay drafts, so the tracer does not see them yet. When a signed
 *    BA locks the record (`data_locked`), only the photos are sent.
 * 2. The customer signs every BA of the module, then the officer signs as "Pelaksana Tugas" /
 *    "Dibuat oleh" with the account's signature.
 * 3. The last signature sends the module to the tracer (server: submitModuleWhenFullySigned).
 *    Kirim Data stays as a fallback when everything is signed but the photos are still drafts.
 */
export default function BaStepScreen() {
    const params = useLocalSearchParams<Record<string, string | undefined>>();
    const {module: moduleKey = '', reff = '', name = '', id, files = '{}', complete} = params;
    const module = moduleKey as InputModule;
    const known = !!INPUT_MODULES[module];
    const screenPadding = useScreenPadding();
    const queryClient = useQueryClient();
    const [sending, setSending] = useState<'submit' | 'draft' | null>(null);
    const [saved, setSaved] = useState<Saved | null>(null);
    // Kept between tries: a retry after a failure never makes a second record or resends a photo.
    const progress = useRef(newSaveProgress(module, reff, id));
    const online = !!saved && !saved.offline;
    const {data: baList, isPending: baPending, dataUpdatedAt} = useBaStatuses(online ? reff : '');
    const savedId = saved?.recordId;
    const {data: detail, refetch: refetchDetail} = useModuleDetail(
        online ? module : undefined, savedId === undefined ? undefined : String(savedId));

    // A signature may have sent the module for review: read its status again after each one.
    useEffect(() => {
        if (dataUpdatedAt) void refetchDetail();
    }, [dataUpdatedAt, refetchDetail]);

    // Saved: back would return to Dokumentasi and save again, so it closes the flow instead.
    useEffect(() => {
        if (!saved) return;
        const sub = BackHandler.addEventListener('hardwareBackPress', () => {
            router.dismissAll();
            return true;
        });
        return () => sub.remove();
    }, [saved]);

    if (!known) return <Text className="m-6 text-center text-slate-600">Modul tidak dikenali: {moduleKey}</Text>;

    const photosComplete = complete === '1';
    const baModule = moduleKey.replace('-', '_');
    const statuses = Object.values(baList?.signatures ?? {}).filter((s) => s.module === baModule);
    const left = baSignaturesLeft(statuses);
    const baDone = !!baList && left.customer.length === 0 && left.officer.length === 0;
    // Sent: no draft photo left (by the server after the last signature, or Kirim Data).
    const photos = Object.values(detail?.photos ?? {});
    const sent = !!saved?.submitted || (photos.length > 0 && !photos.some((p) => p.status === 'draft'));
    const canSubmit = online && !sent && photosComplete && baDone;

    async function refresh() {
        await Promise.all([
            queryClient.invalidateQueries({queryKey: ['modules']}),
            queryClient.invalidateQueries({queryKey: customerKeys.all}),
            queryClient.invalidateQueries({queryKey: baKeys.customer(reff)}),
        ]);
    }

    /** Step 1: data, materials and photos, all kept as a draft. */
    async function saveDraft() {
        const {token, user} = useAuth.getState();
        if (!token || !user) return;

        setSending('draft');
        try {
            const {offline} = await saveModule({
                module, reff,
                fields: moduleFieldsFromParams(module, params),
                editing: !!id,
                dataLocked: params.data_locked === '1',
                files: JSON.parse(files) as Record<string, PickedFile>,
                progress: progress.current,
                submit: false,
                token, userId: user.id,
            });
            if (!offline) await refresh();
            setSaved({offline, submitted: false, recordId: progress.current.recordId});
        } catch (e) {
            await notify('Gagal', errorMessage(e));
        } finally {
            setSending(null);
        }
    }

    /** Step 3: every BA signed, the draft photos go to the tracer. */
    async function submit() {
        const {token, user} = useAuth.getState();
        const recordId = progress.current.recordId;
        if (!token || !user || recordId === undefined || !(await ensureOnline('Kirim Data'))) return;

        setSending('submit');
        try {
            await sendOnline(token, user.id,
                moduleSubmitRequest(module, recordId, moduleLabel(module, reff), progress.current.group));
            await refresh();
            setSaved({offline: false, submitted: true, recordId});
        } catch (e) {
            await notify('Gagal mengirim', errorMessage(e));
        } finally {
            setSending(null);
        }
    }

    const waitingFor = !photosComplete ? 'Foto Dokumentasi belum lengkap: lengkapi lewat Edit, lalu kirim.'
        : left.customer.length > 0 ? `Menunggu tanda tangan pelanggan: ${left.customer.map((s) => s.short_label).join(', ')}.`
            : left.officer.length > 0 ? `Menunggu tanda tangan petugas: ${left.officer.map((s) => s.short_label).join(', ')}.`
                : null;

    return (
        <ScrollView contentContainerStyle={screenPadding}>
            <Stack.Screen options={{
                title: 'Tanda Tangan BA',
                headerBackVisible: !saved,
                gestureEnabled: !saved,
            }}/>
            <VStack space="lg">
                <CustomerNameCard name={name} reff={reff}/>

                {!saved ? (
                    <>
                        <Card className="rounded-xl border border-slate-200 bg-white p-4">
                            <Text size="sm" className="text-slate-700">
                                Simpan data dan foto sebagai draft dulu. Setelah itu pelanggan dan petugas
                                menandatangani BA, lalu data bisa dikirim untuk review.
                            </Text>
                            {!photosComplete && (
                                <Text size="xs" className="mt-2 text-amber-700">
                                    Foto Dokumentasi belum lengkap: data belum bisa dikirim untuk review.
                                </Text>
                            )}
                        </Card>
                        <Button className="h-11 rounded-xl" style={{backgroundColor: Brand.navy}}
                                isDisabled={!!sending} onPress={saveDraft}>
                            <FontAwesome6 name="floppy-disk" size={14} color="white"/>
                            <ButtonText>{sending === 'draft' ? 'Menyimpan...' : 'Simpan Draft'}</ButtonText>
                        </Button>
                    </>
                ) : saved.offline ? (
                    <>
                        <Card className="rounded-xl border border-amber-300 bg-amber-50 p-4">
                            <HStack space="sm" className="items-start">
                                <FontAwesome6 name="wifi" size={14} color="#b45309"/>
                                <Text size="sm" className="flex-1 text-amber-900">
                                    Tidak ada sinyal: data (draft) disimpan di HP dan dikirim otomatis saat online.
                                    Tanda tangan BA bisa diambil sekarang dari pratinjau offline. Setelah online,
                                    buka Edit untuk tanda tangan petugas dan Kirim Data.
                                </Text>
                            </HStack>
                        </Card>
                        <BaSignatureCard reff={reff} modules={[baModule]}/>
                        <Button className="h-11 rounded-xl" style={{backgroundColor: Brand.navy}}
                                onPress={() => router.dismissAll()}>
                            <ButtonText>Selesai</ButtonText>
                        </Button>
                    </>
                ) : (
                    <>
                        <Card className={`rounded-xl border p-4 ${sent ? 'border-emerald-300 bg-emerald-50' : 'border-sky-200 bg-sky-50'}`}>
                            <HStack space="sm" className="items-start">
                                <FontAwesome6 name={sent ? 'circle-check' : 'floppy-disk'} size={14}
                                              color={sent ? '#047857' : '#0369a1'}/>
                                <Text size="sm" className={`flex-1 ${sent ? 'text-emerald-900' : 'text-sky-900'}`}>
                                    {sent
                                        ? 'Data terkirim ke review tracer.'
                                        : 'Draft tersimpan. Ambil tanda tangan pelanggan, lalu tanda tangan petugas: '
                                        + 'setelah semua BA ditandatangani, data otomatis terkirim ke review tracer.'}
                                </Text>
                            </HStack>
                        </Card>
                        <BaSignatureCard reff={reff} modules={[baModule]}/>
                        {!sent && <OfficerSignatureCard reff={reff} waiting={left.officer}/>}
                        {!sent && !baPending && waitingFor && (
                            <Text size="xs" className="text-center text-slate-500">{waitingFor}</Text>
                        )}
                        {/* Everything signed but still a draft (e.g. signed before the automatic send). */}
                        {canSubmit && (
                            <Button className="h-11 rounded-xl bg-green-600" isDisabled={!!sending} onPress={submit}>
                                <FontAwesome6 name="paper-plane" size={14} color="white"/>
                                <ButtonText>{sending === 'submit' ? 'Mengirim...' : 'Kirim Data'}</ButtonText>
                            </Button>
                        )}
                        <Button variant="outline" className="h-11 rounded-xl" onPress={() => router.dismissAll()}>
                            <ButtonText style={{color: Brand.navy}}>{sent ? 'Selesai' : 'Selesai (tetap draft)'}</ButtonText>
                        </Button>
                    </>
                )}
            </VStack>
        </ScrollView>
    );
}
