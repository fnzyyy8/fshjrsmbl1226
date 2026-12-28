import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import {useQuery} from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import {Image} from 'expo-image';
import {useState} from 'react';
import {Modal, View} from 'react-native';

import {StampCamera} from '@/components/camera/stamp-camera';
import {Text} from '@/components/ui/text';
import {VStack} from '@/components/ui/vstack';
import type {CustomerLookup} from '@/domains/customers/types';
import {draftStorage, draftStore} from '@/domains/drafts';
import {filledSlots, isRejectedPhoto} from '@/domains/drafts/completeness';
import {type LockState, photoLocked} from '@/domains/drafts/dependents';
import {draftSync} from '@/domains/drafts/sync-runner';
import {type DraftPhoto, draftKey} from '@/domains/drafts/types';
import {deleteModulePhoto} from '@/domains/modules/api';
import type {InputModule} from '@/domains/modules/config';
import {ISOMETRIC_SLOT, ISOMETRIC_WEB_MESSAGE, photoSlotsFor} from '@/domains/modules/isometric';
import {SavedPhotoPreview} from '@/domains/photos/components/saved-photo-preview';
import {pdfThumbnail} from '@/domains/photos/pdf-thumbnail';
import type {PhotoSlot} from '@/domains/photos/slots';
import {fromServerTime, type StampInfo, toServerTime} from '@/domains/photos/stamps';
import {Notice, Pill, type Tone, WorkButton, WorkCard} from '@/domains/work/components/parts';
import type {WorkModule} from '@/domains/work/use-module-record';
import {confirmDialog, notify} from '@/lib/dialog';
import {ensureOnline} from '@/lib/offline-sync';
import {pickPhoto} from '@/lib/permissions';
import {queryClient} from '@/lib/query-client';
import {can} from '@/lib/roles';
import {useAuth} from '@/stores/auth';

/** Pipe length printed on the pneumatic stamps (material step, metres). */
const PIPE_FIELDS: Partial<Record<InputModule, { key: string, label: string }>> = {
    sk: {key: 'panjang_pipa_gl_medium_m', label: 'Pipa SK'},
    sr: {key: 'panjang_pipa_pe_20mm_m', label: 'Pipa SR'},
};

const PREVIEW = {width: '100%', aspectRatio: 4 / 3, borderRadius: 8, backgroundColor: '#f1f5f9'} as const;

/** A photo or PDF of the draft; the PDF's first page is drawn again from the file. */
function DraftPhotoPreview({photo}: { photo: DraftPhoto }) {
    const uri = draftStorage.photoUri(photo.file);
    const {data: thumb} = useQuery({
        queryKey: ['draft-pdf-thumbnail', photo.file],
        queryFn: async () => (await pdfThumbnail(uri)) ?? null,
        enabled: !!photo.pdfName, networkMode: 'always', staleTime: Infinity, gcTime: 0,
    });
    // contain: "cover" cut a portrait photo's top and bottom, where the stamp and the logo are.
    if (!photo.pdfName) return <Image source={{uri}} contentFit="contain" style={PREVIEW}/>;
    return (
        <VStack space="xs">
            {thumb ? <Image source={{uri: thumb}} contentFit="contain" style={PREVIEW}/>
                : <FontAwesome6 name="file-pdf" size={28} color="#dc2626"/>}
            <Text size="xs" className="text-slate-500" numberOfLines={1}>{photo.pdfName}</Text>
        </VStack>
    );
}

/**
 * Dokumentasi of SK / SR / Gas In: every photo is kept on the phone at once. After the customer
 * signed only a rejected photo can be replaced (`lock`); `readOnly` closes all of them.
 */
export function PhotosStep({work, customer, lock, readOnly, flush, onStartTime}: {
    work: WorkModule, customer: CustomerLookup | undefined, lock: LockState, readOnly: boolean,
    /** Writes what was typed first: the draft must exist with its values before a photo joins it. */
    flush: () => Promise<void>,
    /** Time of the pneumatic "start" photo, saved with the data. */
    onStartTime: (value: string) => void,
}) {
    const {module, ref, view, seed} = work;
    const [camera, setCamera] = useState<PhotoSlot | null>(null);
    // Only a super admin removes a photo; others replace it with a new one.
    const canRemove = can.removePhoto(useAuth((s) => s.user));

    const source = view.values.isometric_source;
    const slots = photoSlotsFor(module, source);
    const filled = filledSlots(module, view);

    async function save(slot: PhotoSlot, file: { uri: string, pdfName?: string, takenAt?: string }) {
        try {
            await flush();
            await draftStore.getState().putPhoto(ref, slot.key, file, seed);
            if (slot.stamp === 'pneumatic_start' && file.takenAt) onStartTime(toServerTime(new Date(file.takenAt)));
        } catch (e) {
            await notify('Gagal menyimpan foto', e instanceof Error ? e.message : 'Ambil ulang fotonya.');
        }
    }

    /** Only the isometric slot takes a file: a PDF scan, or a gallery image. */
    async function upload(slot: PhotoSlot) {
        if (slot.pdf) {
            const result = await DocumentPicker.getDocumentAsync({type: 'application/pdf'});
            if (!result.canceled) await save(slot, {uri: result.assets[0].uri, pdfName: result.assets[0].name});
            return;
        }
        const picked = await pickPhoto();
        if (picked) await save(slot, {uri: picked.uri});
    }

    /** A photo only on the phone goes at once; one on the server is deleted there. */
    async function remove(slot: PhotoSlot) {
        const own = view.photos[slot.key];
        const onServer = view.base?.photos[slot.key];
        const unsent = !!own && own.uploadedRevision < own.revision;
        if (unsent || !onServer || view.recordId === undefined) {
            if (await confirmDialog('Hapus foto?', `${slot.label} dihapus dari HP ini.`, 'Hapus')) {
                await draftStore.getState().clearPhoto(ref, slot.key);
            }
            return;
        }
        if (!(await ensureOnline('Hapus foto'))) return;
        if (!(await confirmDialog('Hapus foto?', `${slot.label} dihapus dari server dan tidak bisa dikembalikan.`, 'Hapus'))) return;
        try {
            const res = await deleteModulePhoto(module, view.recordId, slot.key);
            if (own) await draftStore.getState().clearPhoto(ref, slot.key);
            await draftSync.run({key: draftKey(ref), refresh: true});
            await queryClient.invalidateQueries({queryKey: ['modules']});
            await notify('Berhasil', res.message);
        } catch (e) {
            await notify('Gagal menghapus', e instanceof Error ? e.message : 'Terjadi kesalahan.');
        }
    }

    const pipe = PIPE_FIELDS[module];
    const stampInfo: Omit<StampInfo, 'officer'> = {
        customerName: customer?.nama_pelanggan ?? '',
        reff: ref.reff,
        projectName: customer?.nama_proyek,
        address: [
            customer?.alamat?.trim(),
            [customer?.rt && `RT. ${customer.rt}`, customer?.rw && `RW. ${customer.rw}`].filter(Boolean).join(' '),
        ].filter(Boolean).join(', '),
        pipeLabel: pipe?.label,
        pipeLength: pipe && (view.values[pipe.key] ?? '').replace(',', '.'),
        pressure: view.values.tekanan_uji,
        holdingTime: view.values.holding_time,
        startAt: fromServerTime(view.values.pneumatic_start_at),
    };

    return (
        <VStack space="md">
            {source === 'aplikasi' && <Notice tone="amber" text={ISOMETRIC_WEB_MESSAGE}/>}
            {slots.map((slot) => {
                const own = view.photos[slot.key];
                const onServer = view.base?.photos[slot.key];
                const rejected = isRejectedPhoto(onServer?.status);
                const locked = readOnly || photoLocked(lock, onServer?.status);
                const has = filled.has(slot.key);
                const lost = work.draft?.lostPhotos?.find((label) => label === slot.label || slot.key === ISOMETRIC_SLOT && label.includes('Isometrik'));
                const [status, tone]: [string, Tone] = rejected ? (has ? ['Foto baru', 'blue'] : ['Ditolak', 'red'])
                    : locked ? ['Terkunci', 'grey'] : has ? ['Tersimpan', 'green'] : ['Belum ada', 'grey'];
                const problem = work.draft?.problem?.fields?.[slot.key]?.[0];

                return (
                    <WorkCard key={slot.key}>
                        <View className="flex-row items-center justify-between gap-2">
                            <Text bold className="flex-1 text-slate-900">{slot.label}</Text>
                            <Pill label={status} tone={tone}/>
                        </View>
                        {has && own ? <DraftPhotoPreview photo={own}/>
                            : onServer && (has || rejected) ? <SavedPhotoPreview photo={onServer} imageOnly/> : null}
                        {rejected && !!onServer?.rejection_reason && (
                            <Text size="sm" className="text-red-800">
                                {has ? 'Foto lama ditolak' : 'Ditolak'}: {onServer.rejection_reason}
                            </Text>
                        )}
                        {!!lost && !has && (
                            <Text size="sm" className="text-red-800">Foto {slot.label} tidak ditemukan di HP. Ambil ulang.</Text>
                        )}
                        {!!problem && <Text size="sm" className="text-red-800">{problem}</Text>}
                        {!locked && (
                            <View className="gap-2">
                                {/* Camera: documentation photos, and the "gambar" isometric (no stamp). */}
                                {!slot.pdf && (
                                    <WorkButton secondary icon="camera" label={has || rejected ? 'Ambil ulang' : 'Ambil foto'}
                                                onPress={() => void flush().then(() => setCamera(slot))}/>
                                )}
                                {slot.key === ISOMETRIC_SLOT && (
                                    <WorkButton secondary icon={slot.pdf ? 'file-pdf' : 'image'} onPress={() => void upload(slot)}
                                                label={slot.pdf ? (has ? 'Ganti PDF' : 'Pilih PDF') : 'Pilih dari galeri'}/>
                                )}
                                {canRemove && (!!own || !!onServer) && (
                                    <WorkButton secondary icon="trash-can" label="Hapus foto" onPress={() => void remove(slot)}/>
                                )}
                            </View>
                        )}
                    </WorkCard>
                );
            })}
            <Modal visible={camera !== null} animationType="slide" statusBarTranslucent navigationBarTranslucent
                   onRequestClose={() => setCamera(null)}>
                {camera && (
                    <StampCamera label={camera.label} stamp={camera.stamp} info={stampInfo}
                                 onConfirm={(uri, takenAt) => {
                                     void save(camera, {uri, takenAt: takenAt.toISOString()});
                                     setCamera(null);
                                 }}/>
                )}
            </Modal>
        </VStack>
    );
}
