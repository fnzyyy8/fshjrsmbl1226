import {router, Stack, useLocalSearchParams} from "expo-router";
import {useQuery, useQueryClient} from "@tanstack/react-query";
import {PHOTO_MODULES, PhotoModule, PhotoSlot} from "@/domains/photos/slots";
import {Text} from "@/components/ui/text";
import {Modal, ScrollView} from "react-native";
import {VStack} from "@/components/ui/vstack";
import {Card} from "@/components/ui/card";
import {HStack} from "@/components/ui/hstack";
import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import {useEffect, useState} from "react";
import {pickPhoto} from "@/lib/permissions";
import {Image} from "expo-image";
import {Button, ButtonText} from "@/components/ui/button";
import {StampCamera} from "@/components/camera/stamp-camera";
import * as DocumentPicker from "expo-document-picker";
import {pdfThumbnail} from "@/domains/photos/pdf-thumbnail";
import {clearOldPickedFiles, keepPickedFile} from "@/domains/photos/picked-files";
import {SavedPhotoPreview} from "@/domains/photos/components/saved-photo-preview";
import {CustomerNameCard} from "@/domains/customers/components/customer-name-card";
import {type InputModule} from "@/domains/modules/config";
import {deleteModulePhoto} from "@/domains/modules/api";
import type {PickedFile} from "@/domains/modules/save-module";
import {customerKeys} from "@/domains/customers/queries";
import {confirmDialog, notify} from "@/lib/dialog";
import {ensureOnline} from "@/lib/offline-sync";
import {useModuleDetail} from "@/domains/modules/queries";
import {useScreenPadding} from "@/lib/use-screen-padding";
import {ISOMETRIC_SLOT, ISOMETRIC_WEB_MESSAGE, photoSlotsFor} from "@/domains/modules/isometric";
import {useAuth} from "@/stores/auth";
import {can} from "@/lib/roles";
import {lookupCustomer} from "@/domains/customers/api";
import {fromServerTime, type StampInfo, toServerTime} from "@/domains/photos/stamps";


type SlotFile = { uri: string, pdfName?: string, thumb?: string }

// Pipe length printed on the pneumatic stamps (material step value, metres).
const PIPE_FIELDS: Record<string, { key: string, label: string }> = {
    sk: {key: 'panjang_pipa_gl_medium_m', label: 'Panjang Pipa SK'},
    sr: {key: 'panjang_pipa_pe_20mm_m', label: 'Panjang Pipa SR'},
}


export default function PhotosScreen() {
    const screenPadding = useScreenPadding();
    // id: editing a saved record; its uploaded photos count as filled until replaced.
    // Everything the earlier steps sent: tanggal, notes, extra fields by column name, materials (JSON).
    const params = useLocalSearchParams<Record<string, string | undefined>>()
    const {module: moduleKey = '', reff = '', name = '', id} = params
    const {data: saved} = useModuleDetail(id ? moduleKey as InputModule : undefined, id)
    // Project, address and RT/RW for the pneumatic stamps (validate-reff, or the data saved offline).
    const {data: customer} = useQuery({
        queryKey: ['customers', 'lookup', reff] as const,
        queryFn: ({signal}) => lookupCustomer(reff, signal),
        enabled: (moduleKey === 'sk' || moduleKey === 'sr') && !!reff,
    })
    // Time of the pneumatic "start" photo: taken now, or saved earlier (the finish stamp prints it).
    const [startAt, setStartAt] = useState<Date | null>(null)
    const savedStartAt = fromServerTime(params.pneumatic_start_at ?? saved?.pneumatic_start_at)

    const config = PHOTO_MODULES[moduleKey as PhotoModule]
    // The chosen isometric source decides the isometric slot ("aplikasi": none, drawn on the web).
    const slots = config ? photoSlotsFor(moduleKey as PhotoModule, params.isometric_source) : []

    const [photos, setPhotos] = useState<Record<string, SlotFile>>({})
    const [cameraSlot, setCameraSlot] = useState<PhotoSlot | null>(null)
    const queryClient = useQueryClient()
    // Only a super admin removes a photo (picked or saved); others replace it with a new one.
    const canRemove = can.removePhoto(useAuth((s) => s.user))

    // Copies of flows left unsaved a week ago go (see domains/photos/picked-files.ts).
    useEffect(() => clearOldPickedFiles(), [])

    /** The slot's file, first copied into the app's own folder so it survives until Simpan Draft. */
    async function savePhoto(key: string, file: SlotFile) {
        try {
            const uri = await keepPickedFile(file.uri)
            setPhotos((prev) => ({...prev, [key]: {...file, uri}}))
        } catch (e) {
            await notify('Gagal menyimpan foto', e instanceof Error ? e.message : 'Ambil ulang fotonya.')
        }
    }

    /** Clears the file picked for the slot (like "Hapus" on the web). */
    function clearPhoto(key: string) {
        setPhotos((prev) => {
            const rest = {...prev}
            delete rest[key]
            return rest
        })
    }

    /** Deletes the photo already on the server (edit only): needs a connection, asks first. */
    async function deleteSaved(slot: PhotoSlot) {
        if (!id) return
        if (!(await ensureOnline('Hapus foto'))) return
        const ok = await confirmDialog('Hapus foto?', `${slot.label} dihapus dari server dan tidak bisa dikembalikan.`, 'Hapus')
        if (!ok) return
        try {
            const res = await deleteModulePhoto(moduleKey as InputModule, id, slot.key)
            await Promise.all([
                queryClient.invalidateQueries({queryKey: ['modules']}),
                queryClient.invalidateQueries({queryKey: customerKeys.all}),
            ])
            await notify('Berhasil', res.message)
        } catch (e) {
            await notify('Gagal menghapus', e instanceof Error ? e.message : 'Terjadi kesalahan.')
        }
    }

    /**
     * Only the isometric slot takes a file: a PDF scan, or a gallery image when the source is
     * "gambar" (which may also use the camera). Documentation photos come from the camera only.
     */
    async function upload(slot: PhotoSlot) {
        if (slot.pdf) {
            const result = await DocumentPicker.getDocumentAsync({type: 'application/pdf'})
            if (result.canceled) return
            const file = result.assets[0]
            await savePhoto(slot.key, {uri: file.uri, pdfName: file.name, thumb: await pdfThumbnail(file.uri)})
            return
        }
        const picked = await pickPhoto()
        if (picked) {
            await savePhoto(slot.key, {uri: picked.uri})
        }
    }

    const stampInfo = ((): Omit<StampInfo, 'officer'> => {
        const materials = params.materials ? JSON.parse(params.materials) as Record<string, string> : {}
        const pipe = PIPE_FIELDS[moduleKey]
        const address = [
            customer?.alamat?.trim(),
            [customer?.rt && `RT. ${customer.rt}`, customer?.rw && `RW. ${customer.rw}`].filter(Boolean).join(' '),
        ].filter(Boolean).join(', ')
        return {
            customerName: name,
            reff,
            projectName: customer?.nama_proyek,
            address,
            pipeLabel: pipe?.label,
            pipeLength: pipe ? String(materials[pipe.key] ?? '').replace(',', '.') : undefined,
            pressure: params.tekanan_uji,
            holdingTime: params.holding_time,
            startAt: startAt ?? savedStartAt,
        }
    })()

    if (!config) return <Text className={styles.reff}>Module Foto tidak dikenali : {moduleKey}</Text>

    // A saved photo the tracer or CGP rejected must be replaced: it does not fill its slot.
    const savedUsable = (key: string) => {
        const status = saved?.photos[key]?.status
        return !!saved?.photos[key] && status !== 'tracer_rejected' && status !== 'cgp_rejected'
    }

    // Every slot has a file: the last page may send the data for review (Kirim Data).
    const complete = slots.every((slot) => photos[slot.key] || savedUsable(slot.key))

    /**
     * Nothing is saved here: the picked files travel to the last page (the BA step), where Simpan Draft
     * saves everything; Kirim Data follows once every BA is signed. Back from there keeps these files.
     */
    function next() {
        const files: Record<string, PickedFile> = {}
        for (const [key, file] of Object.entries(photos)) files[key] = {uri: file.uri, pdfName: file.pdfName}
        router.push({
            pathname: '/ba-step/[module]',
            params: {
                ...params, module: moduleKey, files: JSON.stringify(files), complete: complete ? '1' : '0',
                // A new start photo: its time is saved with the record (moduleFieldsFromParams).
                ...(startAt ? {pneumatic_start_at: toServerTime(startAt)} : {}),
            },
        })
    }

    return (
        <ScrollView contentContainerStyle={screenPadding}>
            <Stack.Screen options={{title: config.title}}/>
            <VStack space="md">
                <CustomerNameCard name={name} reff={reff}/>
                {params.isometric_source === 'aplikasi' && (
                    <Card className="border border-amber-200 bg-amber-50 p-4">
                        <Text className="text-sm text-amber-800">{ISOMETRIC_WEB_MESSAGE}</Text>
                    </Card>
                )}
                {
                    slots.map((slot) => (
                        <Card key={slot.key} className="p-4">
                            <VStack space="sm">
                                <Text className="font-semibold text-slate-800">{slot.label}</Text>
                                {
                                    photos[slot.key]?.thumb ?
                                        (<VStack space="xs">
                                            <Image source={{uri: photos[slot.key].thumb}}
                                                   contentFit="contain"
                                                   style={{
                                                       width: "100%",
                                                       aspectRatio: 4 / 3,
                                                       borderRadius: 8,
                                                       backgroundColor: "#f1f5f9"
                                                   }}
                                            />
                                            <Text className="text-xs text-slate-500">
                                                {photos[slot.key].pdfName}
                                            </Text>
                                        </VStack>) :
                                        photos[slot.key]?.pdfName ?
                                            (
                                                <HStack space="sm" className="items-center rounded-md bg-slate-100 p-3">
                                                    <FontAwesome6 name="file-pdf" size={20} color="#dc2626"/>
                                                    <Text className="text-xs text-slate-500"
                                                          numberOfLines={1}>
                                                        {photos[slot.key].pdfName}
                                                    </Text>
                                                </HStack>
                                            ) :
                                            photos[slot.key] ? (
                                                    // contain: "cover" cut a portrait photo's top and bottom,
                                                    // where the stamp and the logo are.
                                                    <Image source={{uri: photos[slot.key].uri}}
                                                           contentFit="contain"
                                                           style={{width: "100%", aspectRatio: 4 / 3, borderRadius: 8, backgroundColor: "#f1f5f9"}}
                                                    />
                                                ) :
                                                saved?.photos[slot.key] ? (
                                                    // Already on the server: Kamera / Upload replaces it.
                                                    <SavedPhotoPreview photo={saved.photos[slot.key]}/>
                                                ) :
                                                <Text className="text-sm text-slate-400">Belum ada Foto</Text>
                                }
                                <HStack space="sm">
                                    {/* Camera: documentation photos, and the "gambar" isometric (no stamp). */}
                                    {(slot.key !== ISOMETRIC_SLOT || !slot.pdf) && (
                                        <Button size="sm"
                                                className={styles.half}
                                                onPress={() => setCameraSlot(slot)}
                                        >
                                            <FontAwesome6 name="camera" size={14} color="white"/>
                                            <ButtonText>Kamera</ButtonText>
                                        </Button>
                                    )}
                                    {/* File: the isometric only, a PDF scan or a gallery image. */}
                                    {slot.key === ISOMETRIC_SLOT && (
                                        <Button size="sm"
                                                variant="outline"
                                                className={styles.half}
                                                onPress={() => upload(slot)}
                                        >
                                            <FontAwesome6 name={slot.pdf ? "file-pdf" : "image"} size={14} color="#334155"/>
                                            <ButtonText>{slot.pdf ? 'Upload PDF' : 'Galeri'}</ButtonText>
                                        </Button>
                                    )}
                                    {canRemove && (!!photos[slot.key] || !!saved?.photos[slot.key]) && (
                                        <Button size="sm"
                                                variant="outline"
                                                className="border-red-300"
                                                accessibilityLabel={`Hapus ${slot.label}`}
                                                // A new pick is cleared first; with none, the server photo is deleted.
                                                onPress={() => photos[slot.key] ? clearPhoto(slot.key) : deleteSaved(slot)}
                                        >
                                            <FontAwesome6 name="trash-can" size={14} color="#b91c1c"/>
                                            <ButtonText className="text-red-700">Hapus</ButtonText>
                                        </Button>
                                    )}
                                </HStack>
                            </VStack>
                        </Card>
                    ))
                }
                <Button className="mt-2 h-11 bg-green-600" onPress={next}>
                    <ButtonText>Lanjut ke Tanda Tangan BA</ButtonText>
                    <FontAwesome6 name="arrow-right" size={14} color="white"/>
                </Button>
            </VStack>
            <Modal visible={cameraSlot !== null}
                   animationType="slide"
                   statusBarTranslucent
                   navigationBarTranslucent
                   onRequestClose={() => setCameraSlot(null)}
            >
                {cameraSlot && <StampCamera
                    label={cameraSlot?.label}
                    stamp={cameraSlot?.stamp}
                    info={stampInfo}
                    onConfirm={(uri, takenAt) => {
                        if (cameraSlot.stamp === 'pneumatic_start') setStartAt(takenAt)
                        void savePhoto(cameraSlot.key, {uri})
                        setCameraSlot(null)
                    }}
                />}
            </Modal>
        </ScrollView>
    )
}

const styles = {
    reff: 'text-sm text-slate-500',
    half: 'flex-1'
}