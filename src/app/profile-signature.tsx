import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import {useQueryClient} from '@tanstack/react-query';
import {Image} from 'expo-image';
import {Stack} from 'expo-router';
import {useState} from 'react';
import {ActivityIndicator, Pressable, ScrollView, Switch, View} from 'react-native';

import {hasInk, SignaturePad, signatureSvgDataUrl, type Stroke} from '@/components/signature-pad';
import {Button, ButtonSpinner, ButtonText} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {HStack} from '@/components/ui/hstack';
import {Text} from '@/components/ui/text';
import {VStack} from '@/components/ui/vstack';
import {Brand} from '@/constants/brand';
import {
    deleteProfileSignature,
    type ProfileSignature,
    saveDrawnSignature,
    uploadSignature,
} from '@/domains/profile-signature/api';
import {profileSignatureKeys, useProfileSignature} from '@/domains/profile-signature/queries';
import {taskKeys} from '@/domains/tasks/queries';
import {confirmDialog, notify} from '@/lib/dialog';
import {ensureOnline} from '@/lib/offline-sync';
import {pickPhoto, type PickedPhoto, takePhoto} from '@/lib/permissions';
import {useScreenPadding} from '@/lib/use-screen-padding';

const PAD_HEIGHT = 220;

type Mode = 'draw' | 'upload';

/**
 * Route: /profile-signature. The account's own signature (My Profile on the web), used to sign
 * "Tugas Anda" documents as "Dibuat oleh" / "Pelaksana Tugas". Drawn on the pad, or a photo /
 * scan of a signature on paper. Needs a connection: it is saved on the server only.
 */
export default function ProfileSignatureScreen() {
    const screenPadding = useScreenPadding();
    const queryClient = useQueryClient();
    const {data, error, isPending} = useProfileSignature();

    const [mode, setMode] = useState<Mode>('draw');
    const [strokes, setStrokes] = useState<Stroke[]>([]);
    const [padWidth, setPadWidth] = useState(0);
    const [drawing, setDrawing] = useState(false);
    const [photo, setPhoto] = useState<PickedPhoto | null>(null);
    const [removeWhiteBg, setRemoveWhiteBg] = useState(true);
    const [busy, setBusy] = useState<'save' | 'delete' | null>(null);

    const canSave = mode === 'draw' ? hasInk(strokes) && padWidth > 0 : !!photo;

    /** The new signature is shown at once; tasks re-read whether one is set. */
    async function done(next: ProfileSignature, message: string) {
        queryClient.setQueryData(profileSignatureKeys.all, next);
        await queryClient.invalidateQueries({queryKey: taskKeys.all});
        setStrokes([]);
        setPhoto(null);
        await notify('Berhasil', message);
    }

    async function save() {
        if (!canSave || !(await ensureOnline('Simpan tanda tangan'))) return;
        setBusy('save');
        try {
            const res = mode === 'draw'
                ? await saveDrawnSignature(signatureSvgDataUrl(strokes, padWidth, PAD_HEIGHT))
                : await uploadSignature({uri: photo!.uri, name: photo!.fileName, type: photo!.mimeType}, removeWhiteBg);
            await done(res.data, res.message ?? 'Tanda tangan Anda berhasil disimpan.');
        } catch (e) {
            await notify('Gagal menyimpan', e instanceof Error ? e.message : 'Terjadi kesalahan.');
        } finally {
            setBusy(null);
        }
    }

    async function remove() {
        if (!(await ensureOnline('Hapus tanda tangan'))) return;
        const ok = await confirmDialog('Hapus tanda tangan?',
            'Dokumen yang sudah ditandatangani tetap. Dokumen baru tidak bisa ditandatangani sampai Anda membuat tanda tangan lagi.',
            'Hapus');
        if (!ok) return;
        setBusy('delete');
        try {
            const res = await deleteProfileSignature();
            await done(res.data, res.message ?? 'Tanda tangan berhasil dihapus.');
        } catch (e) {
            await notify('Gagal menghapus', e instanceof Error ? e.message : 'Terjadi kesalahan.');
        } finally {
            setBusy(null);
        }
    }

    return (
        <ScrollView scrollEnabled={!drawing} contentContainerStyle={screenPadding}>
            <Stack.Screen options={{title: 'Tanda Tangan Saya'}}/>
            <VStack space="lg">
                <Card className="rounded-xl border border-slate-200 bg-white p-4">
                    <Text bold className="text-slate-900">Tanda tangan tersimpan</Text>
                    <Text size="sm" className="mb-3 text-slate-500">
                        Dipakai untuk menandatangani dokumen di Tugas Anda (Dibuat oleh / Pelaksana Tugas).
                    </Text>
                    {isPending && !error ? <ActivityIndicator color={Brand.navy}/>
                        : !data ? (
                            <Text size="sm" className="text-red-600">{error?.message ?? 'Gagal memuat tanda tangan.'}</Text>
                        ) : data.image ? (
                            <VStack space="sm">
                                <View className="rounded-lg border border-slate-200 bg-slate-50 p-2">
                                    <Image source={{uri: data.image}} contentFit="contain"
                                           style={{width: '100%', height: 120}}/>
                                </View>
                                <HStack className="items-center justify-between">
                                    <Text size="xs" className="text-slate-500">Diperbarui {data.updated_at ?? '-'}</Text>
                                    <Pressable onPress={remove} disabled={!!busy} hitSlop={8} accessibilityRole="button">
                                        <Text size="sm" className="text-red-700">
                                            {busy === 'delete' ? 'Menghapus...' : 'Hapus'}
                                        </Text>
                                    </Pressable>
                                </HStack>
                            </VStack>
                        ) : (
                            <Text size="sm" className="text-amber-700">Belum ada tanda tangan. Buat di bawah ini.</Text>
                        )}
                </Card>

                <Card className="rounded-xl border border-slate-200 bg-white p-4">
                    <VStack space="md">
                        <Text bold className="text-slate-900">
                            {data?.has_signature ? 'Ganti tanda tangan' : 'Daftarkan tanda tangan'}
                        </Text>
                        <HStack space="sm">
                            {([['draw', 'Gambar', 'pen'], ['upload', 'Foto / Upload', 'image']] as const).map(([key, label, icon]) => (
                                <Pressable key={key} onPress={() => setMode(key)} accessibilityRole="tab"
                                           accessibilityState={{selected: mode === key}}
                                           className={`flex-1 flex-row items-center justify-center gap-2 rounded-lg border py-2 ${mode === key ? 'border-sky-600 bg-sky-50' : 'border-slate-200 bg-white'}`}>
                                    <FontAwesome6 name={icon} size={13} color={mode === key ? '#0284c7' : '#64748b'}/>
                                    <Text size="sm" className={mode === key ? 'font-semibold text-sky-700' : 'text-slate-600'}>
                                        {label}
                                    </Text>
                                </Pressable>
                            ))}
                        </HStack>

                        {mode === 'draw' ? (
                            <VStack space="xs">
                                <HStack className="items-center justify-between">
                                    <Text size="sm" className="font-semibold text-slate-700">Tanda tangan di kotak ini</Text>
                                    <Pressable onPress={() => setStrokes([])} hitSlop={8} accessibilityRole="button">
                                        <Text size="sm" className="text-sky-700">Ulangi</Text>
                                    </Pressable>
                                </HStack>
                                <SignaturePad strokes={strokes} onChange={setStrokes} onDrawing={setDrawing}
                                              onWidth={setPadWidth} height={PAD_HEIGHT}/>
                            </VStack>
                        ) : (
                            <VStack space="sm">
                                <Text size="sm" className="text-slate-600">
                                    Foto tanda tangan di kertas putih, atau pilih gambar PNG / JPG (maks. 2 MB).
                                </Text>
                                {photo && (
                                    <View className="rounded-lg border border-slate-200 bg-slate-50 p-2">
                                        <Image source={{uri: photo.uri}} contentFit="contain"
                                               style={{width: '100%', height: 160}}/>
                                    </View>
                                )}
                                <HStack space="sm">
                                    <Button size="sm" className="flex-1" onPress={async () => {
                                        const picked = await takePhoto();
                                        if (picked) setPhoto(picked);
                                    }}>
                                        <FontAwesome6 name="camera" size={14} color="white"/>
                                        <ButtonText>Kamera</ButtonText>
                                    </Button>
                                    <Button size="sm" variant="outline" className="flex-1" onPress={async () => {
                                        const picked = await pickPhoto();
                                        if (picked) setPhoto(picked);
                                    }}>
                                        <FontAwesome6 name="image" size={14} color="#334155"/>
                                        <ButtonText>Galeri</ButtonText>
                                    </Button>
                                </HStack>
                                <HStack className="items-center justify-between">
                                    <Text size="sm" className="flex-1 text-slate-700">Hapus latar putih kertas</Text>
                                    <Switch value={removeWhiteBg} onValueChange={setRemoveWhiteBg}/>
                                </HStack>
                            </VStack>
                        )}

                        <Button className="h-11 rounded-xl" style={{backgroundColor: Brand.green}}
                                isDisabled={!canSave || !!busy} onPress={save}>
                            {busy === 'save' ? <ButtonSpinner color="#fff"/> : <ButtonText>Simpan Tanda Tangan</ButtonText>}
                        </Button>
                    </VStack>
                </Card>
            </VStack>
        </ScrollView>
    );
}
