import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import {useQueryClient} from '@tanstack/react-query';
import {File} from 'expo-file-system';
import {router, Stack, useLocalSearchParams} from 'expo-router';
import {useEffect, useMemo, useState} from 'react';
import {ActivityIndicator, Pressable, ScrollView, View} from 'react-native';

import {PdfPages} from '@/components/pdf-pages';
import {hasInk, SignaturePad, signatureSvgDataUrl, type Stroke} from '@/components/signature-pad';
import {Button, ButtonSpinner, ButtonText} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {HStack} from '@/components/ui/hstack';
import {Input, InputField} from '@/components/ui/input';
import {Text} from '@/components/ui/text';
import {VStack} from '@/components/ui/vstack';
import {Brand} from '@/constants/brand';
import {cachedBaPdf, downloadBaPdf, saveBaData, signBaRequest} from '@/domains/ba-signatures/api';
import {buildBaPreview, pendingModuleValues} from '@/domains/ba-signatures/preview';
import {baKeys, useBaStatuses} from '@/domains/ba-signatures/queries';
import {customerKeys} from '@/domains/customers/queries';
import {findOfflineCustomer} from '@/domains/offline-customers/storage';
import {notify} from '@/lib/dialog';
import {sendOrQueue, useQueueItems} from '@/lib/offline-queue';
import {useIsOnline} from '@/lib/offline-sync';
import {useScreenPadding} from '@/lib/use-screen-padding';
import {useAuth} from '@/stores/auth';

const PAD_HEIGHT = 220;

/**
 * Route: /signatures/{reff}/{baType}. Same two steps as the web modal: 1) the customer reads the BA,
 * 2) signs. Works without signal: the PDF comes from the phone and the signature waits in the outbox.
 *
 * Which document the customer reads: online, the server's (official) PDF. Offline, the PDF saved on
 * the phone while its data is still current; when SK / SR / Gas In data of the customer waits in the
 * outbox, or no PDF was saved, a preview made on the phone from the template (signed_on_preview).
 */
export default function BaSignScreen() {
    const {reff = '', baType = ''} = useLocalSearchParams<{ reff: string, baType: string }>();
    const {token, user} = useAuth();
    // Root-stack page: outside <OfflineSyncProvider>.
    const isOnline = useIsOnline();
    const screenPadding = useScreenPadding();
    const queryClient = useQueryClient();
    const {data} = useBaStatuses(reff);
    const status = data?.signatures[baType];
    const label = status?.short_label ?? baType.toUpperCase();

    const [step, setStep] = useState<1 | 2>(1);
    const [pdf, setPdf] = useState<File | null>(() => cachedBaPdf(reff, baType));
    // Bumped when a newer PDF replaces the saved one (same file path): its pages are rendered again.
    const [pdfVersion, setPdfVersion] = useState(0);
    // The online download finished (or failed); until then a spinner shows while online.
    const [downloaded, setDownloaded] = useState(false);
    const [pdfError, setPdfError] = useState<string | null>(null);

    // Module data of this customer not sent yet: the saved PDF is older than it.
    const queue = useQueueItems();
    const pending = useMemo(
        () => pendingModuleValues(queue.filter((i) => i.userId === user?.id), reff),
        [queue, user?.id, reff],
    );
    const pendingKey = JSON.stringify(pending);
    const usePreview = isOnline === false && (!pdf || pendingKey !== '{}');
    // URI of the preview made on the phone; 'none' when it cannot be made (no template / values).
    const [preview, setPreview] = useState<string | null>(null);

    // null until edited: the customer's name is the default (anyone may sign for them).
    const [editedName, setSignerName] = useState<string | null>(null);
    const signerName = editedName ?? data?.customer.nama_pelanggan ?? '';
    const [strokes, setStrokes] = useState<Stroke[]>([]);
    const [padWidth, setPadWidth] = useState(0);
    const [drawing, setDrawing] = useState(false);
    const [saving, setSaving] = useState(false);

    // Saved in Data Offline: only then is the PDF (and preview data) kept on the phone.
    const [savedOffline, setSavedOffline] = useState<boolean | null>(null);
    useEffect(() => {
        if (!user) return;
        let cancelled = false;
        findOfflineCustomer(user, reff)
            .then((c) => !cancelled && setSavedOffline(!!c))
            .catch(() => !cancelled && setSavedOffline(false));
        return () => {
            cancelled = true;
        };
    }, [user, reff]);

    // Online: always fetch the latest PDF (kept for offline use when the customer is saved offline).
    useEffect(() => {
        if (!isOnline || !token || savedOffline === null) return;
        let cancelled = false;
        // Fresh values for a later offline preview too.
        if (savedOffline) saveBaData(reff).catch(() => undefined);
        downloadBaPdf(reff, baType, token, savedOffline)
            .then((file) => {
                if (!cancelled) {
                    setPdf(file);
                    setPdfVersion((v) => v + 1);
                    setPdfError(null);
                }
            })
            .catch((e) => {
                if (!cancelled) setPdfError(e instanceof Error ? e.message : 'Dokumen gagal diunduh.');
            })
            .finally(() => {
                if (!cancelled) setDownloaded(true);
            });
        return () => {
            cancelled = true;
        };
    }, [isOnline, token, reff, baType, savedOffline]);

    // Offline and the saved PDF is missing or older than the data on the phone: make the preview.
    useEffect(() => {
        if (!usePreview || !user) return;
        let cancelled = false;
        buildBaPreview({userId: user.id, reff, baType, pending: JSON.parse(pendingKey)})
            .then((uri) => !cancelled && setPreview(uri ?? 'none'))
            .catch(() => !cancelled && setPreview('none'));
        return () => {
            cancelled = true;
        };
    }, [usePreview, user, reff, baType, pendingKey]);

    const loadingPdf = (!!isOnline && !!token && !downloaded) || (usePreview && preview === null);

    // A different document must be confirmed again.
    const [confirmedFor, setConfirmedFor] = useState<string | null>(null);
    const previewUri = usePreview && preview && preview !== 'none' ? preview : null;
    // The document the customer reads; signing stays locked without one.
    const docUri = usePreview ? previewUri : pdf?.uri ?? null;
    const confirmed = !!docUri && confirmedFor === docUri;

    async function openPdf() {
        try {
            const file = previewUri ? new File(previewUri) : pdf;
            await file?.preview({title: `${label} · ${reff}`, mimeType: 'application/pdf'});
        } catch {
            await notify('Tidak bisa membuka', 'Pasang aplikasi pembaca PDF di HP ini.');
        }
    }

    async function save() {
        if (!token || !user) return;
        if (!hasInk(strokes) || padWidth === 0) {
            await notify('Tanda tangan kosong', 'Silakan bubuhkan tanda tangan pelanggan terlebih dahulu.');
            return;
        }
        if (!signerName.trim()) {
            await notify('Nama wajib diisi', 'Tulis nama penanda tangan.');
            return;
        }

        setSaving(true);
        try {
            const result = await sendOrQueue(token, user.id, signBaRequest({
                reff, baType, shortLabel: label,
                signerName: signerName.trim(),
                signature: signatureSvgDataUrl(strokes, padWidth, PAD_HEIGHT),
                signedAt: new Date().toISOString(),
                onPreview: !!previewUri,
            }));
            if (result.queued) {
                await notify('Tersimpan di HP', 'Tidak ada sinyal. Tanda tangan dikirim otomatis saat online.');
            } else {
                await queryClient.invalidateQueries({queryKey: baKeys.customer(reff)});
                await queryClient.invalidateQueries({queryKey: customerKeys.detail(reff)});
                await notify('Berhasil', `Tanda tangan ${label} berhasil disimpan.`);
            }
            router.back();
        } catch (e) {
            await notify('Gagal menyimpan', e instanceof Error ? e.message : 'Terjadi kesalahan.');
        } finally {
            setSaving(false);
        }
    }

    return (
        <ScrollView scrollEnabled={!drawing}
                    contentContainerStyle={screenPadding}
                    keyboardShouldPersistTaps="handled">
            <Stack.Screen options={{title: `Tanda Tangan ${label}`}}/>
            <VStack space="lg">
                <Card className="rounded-xl border border-slate-200 bg-white p-4">
                    <Text bold className="text-slate-900">{status?.label ?? label}</Text>
                    <Text size="sm" className="text-slate-500">
                        {reff}{data?.customer.nama_pelanggan ? ` · ${data.customer.nama_pelanggan}` : ''}
                    </Text>
                    <HStack space="sm" className="mt-3">
                        {(['Baca Dokumen', 'Tanda Tangan'] as const).map((text, i) => {
                            const active = step === i + 1;
                            const done = step > i + 1;
                            return (
                                <Text key={text} size="xs"
                                      className={`overflow-hidden rounded-full px-3 py-1 font-semibold ${active ? 'bg-sky-600 text-white' : done ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                                    {i + 1}. {text}
                                </Text>
                            );
                        })}
                    </HStack>
                </Card>

                {step === 1 ? (
                    <Card className="rounded-xl border border-slate-200 bg-white p-4">
                        <VStack space="md">
                            {loadingPdf && !docUri && (
                                <HStack space="sm" className="items-center justify-center py-6">
                                    <ActivityIndicator color={Brand.navy}/>
                                    <Text size="sm" className="text-slate-500">Mengunduh dokumen…</Text>
                                </HStack>
                            )}
                            {previewUri && (
                                <View className="rounded-lg border border-amber-300 bg-amber-50 p-3">
                                    <Text size="sm" className="font-semibold text-amber-900">
                                        Pratinjau — dokumen resmi dibuat saat online
                                    </Text>
                                    <Text size="xs" className="mt-1 text-amber-800">
                                        Dibuat di HP dari template dan data terbaru. Tata letak dokumen resmi bisa sedikit berbeda.
                                    </Text>
                                </View>
                            )}
                            {docUri ? (
                                // Every page in the app, so the customer reads the whole BA here.
                                <PdfPages key={`${docUri}-${pdfVersion}`} uri={docUri} onPressPage={openPdf}/>
                            ) : !loadingPdf && (
                                <View className="rounded-lg border border-amber-300 bg-amber-50 p-3">
                                    <Text size="sm" className="text-amber-900">
                                        {pdfError && isOnline
                                            ? pdfError
                                            : 'Dokumen belum bisa dibaca offline. Saat ada sinyal, simpan pelanggan di Data Offline agar dokumen dan template BA ikut tersimpan.'}
                                    </Text>
                                </View>
                            )}
                            {docUri && (
                                <Button variant="outline" className="rounded-xl" onPress={openPdf}>
                                    <FontAwesome6 name="magnifying-glass-plus" size={13} color={Brand.slate700}/>
                                    <ButtonText className="text-slate-700">Perbesar di Aplikasi PDF</ButtonText>
                                </Button>
                            )}
                            {!isOnline && docUri && !previewUri && (
                                <Text size="xs" className="text-slate-500">Offline: dokumen dari salinan di HP.</Text>
                            )}

                            <Pressable onPress={() => setConfirmedFor(confirmed ? null : docUri)} accessibilityRole="checkbox"
                                       disabled={!docUri}
                                       accessibilityState={{checked: confirmed, disabled: !docUri}}
                                       className="flex-row items-start gap-3 rounded-lg bg-slate-50 p-3">
                                <FontAwesome6 name={confirmed ? 'square-check' : 'square'} size={20}
                                              color={confirmed ? Brand.navy : '#94a3b8'}/>
                                <Text size="sm" className="flex-1 text-slate-700">
                                    Pelanggan sudah membaca dan menyetujui isi dokumen {label}.
                                </Text>
                            </Pressable>

                            <Button className="h-11 rounded-xl" style={{backgroundColor: Brand.navy}}
                                    isDisabled={!confirmed || !docUri} onPress={() => setStep(2)}>
                                <ButtonText>Lanjut Tanda Tangan</ButtonText>
                            </Button>
                        </VStack>
                    </Card>
                ) : (
                    <Card className="rounded-xl border border-slate-200 bg-white p-4">
                        <VStack space="md">
                            <VStack space="xs">
                                <Text size="sm" className="font-semibold text-slate-700">Nama penanda tangan</Text>
                                <Input className="border-slate-300 bg-white dark:bg-white">
                                    <InputField className="text-slate-900 placeholder:text-slate-400"
                                                placeholder="Nama pelanggan / perwakilan"
                                                value={signerName} onChangeText={setSignerName}/>
                                </Input>
                            </VStack>

                            <VStack space="xs">
                                <HStack className="items-center justify-between">
                                    <Text size="sm" className="font-semibold text-slate-700">Tanda tangan pelanggan</Text>
                                    <Pressable onPress={() => setStrokes([])} hitSlop={8} accessibilityRole="button">
                                        <Text size="sm" className="text-sky-700">Ulangi</Text>
                                    </Pressable>
                                </HStack>
                                <SignaturePad strokes={strokes} onChange={setStrokes} onDrawing={setDrawing}
                                              onWidth={setPadWidth} height={PAD_HEIGHT}/>
                            </VStack>

                            <HStack space="md">
                                <Button variant="outline" className="flex-1 rounded-xl" isDisabled={saving}
                                        onPress={() => setStep(1)}>
                                    <ButtonText className="text-slate-700">Kembali</ButtonText>
                                </Button>
                                <Button className="h-11 flex-1 rounded-xl" style={{backgroundColor: Brand.green}}
                                        isDisabled={saving || !hasInk(strokes)} onPress={save}>
                                    {saving ? <ButtonSpinner color="#fff"/> : <ButtonText>Simpan</ButtonText>}
                                </Button>
                            </HStack>
                            {!isOnline && (
                                <Text size="xs" className="text-center text-slate-500">
                                    Offline: tanda tangan disimpan di HP dan dikirim otomatis saat online.
                                </Text>
                            )}
                        </VStack>
                    </Card>
                )}
            </VStack>
        </ScrollView>
    );
}
