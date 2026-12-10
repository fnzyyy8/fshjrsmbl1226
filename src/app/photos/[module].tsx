import {router, Stack, useLocalSearchParams} from "expo-router";
import {useQueryClient} from "@tanstack/react-query";
import {PHOTO_MODULES, PhotoModule, PhotoSlot} from "@/domains/photos/slots";
import {Text} from "@/components/ui/text";
import {Modal, ScrollView} from "react-native";
import {VStack} from "@/components/ui/vstack";
import {Card} from "@/components/ui/card";
import {HStack} from "@/components/ui/hstack";
import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import {useRef, useState} from "react";
import {pickPhoto} from "@/lib/permissions";
import {Image} from "expo-image";
import {Button, ButtonText} from "@/components/ui/button";
import {StampCamera} from "@/components/camera/stamp-camera";
import * as DocumentPicker from "expo-document-picker";
import {pdfThumbnail} from "@/domains/photos/pdf-thumbnail";
import {CustomerNameCard} from "@/domains/customers/components/customer-name-card";
import {type ExtraField, INPUT_MODULES, type InputModule} from "@/domains/modules/config";
import {deleteModulePhoto, type ModuleFields, modulePhotoRequest, moduleSaveRequest} from "@/domains/modules/api";
import {offlineQueue, RECORD_PLACEHOLDER, sendOnline, sendOrQueue, type NewQueueItem} from "@/lib/offline-queue";
import {useAuth} from "@/stores/auth";
import {customerKeys} from "@/domains/customers/queries";
import {confirmDialog, notify} from "@/lib/dialog";
import {ensureOnline} from "@/lib/offline-sync";
import {ApiError} from "@/services/api";
import {useModuleDetail} from "@/domains/modules/queries";


type SlotFile = { uri: string, pdfName?: string, thumb?: string }

/** Ties a record and its photos together in the offline queue (see RECORD_PLACEHOLDER). */
function newGroupId(prefix: string): string {
    return `${prefix}-${Date.now()}`
}


export default function PhotosScreen() {
    // id: editing a saved record; its uploaded photos count as filled until replaced.
    // Everything the earlier steps sent: tanggal, notes, extra fields by column name, materials (JSON).
    const params = useLocalSearchParams<Record<string, string | undefined>>()
    const {module: moduleKey = '', reff = '', name = '', id} = params
    const {data: saved} = useModuleDetail(id ? moduleKey as InputModule : undefined, id)

    const config = PHOTO_MODULES[moduleKey as PhotoModule]

    const [photos, setPhotos] = useState<Record<string, SlotFile>>({})
    const [cameraSlot, setCameraSlot] = useState<PhotoSlot | null>(null)
    const [sending, setSending] = useState(false)
    // Record made by an earlier try that failed on a photo: a retry updates it instead of a duplicate.
    const [createdId, setCreatedId] = useState<number | null>(null)
    // Slots already uploaded by an earlier try: a retry skips them.
    const sentSlots = useRef(new Set<string>())
    const queryClient = useQueryClient()

    function savePhoto(key: string, file: SlotFile) {
        setPhotos((prev) => ({...prev, [key]: file}))
        // A new file for the slot must be sent again.
        sentSlots.current.delete(key)
    }

    /** Clears the file picked for the slot (like "Hapus" on the web). */
    function clearPhoto(key: string) {
        setPhotos((prev) => {
            const rest = {...prev}
            delete rest[key]
            return rest
        })
        sentSlots.current.delete(key)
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

    async function upload(slot: PhotoSlot) {
        if (slot.pdf) {
            const result = await DocumentPicker.getDocumentAsync({type: ['image/*', 'application/pdf']})
            if (result.canceled) return
            const file = result.assets[0]
            const isPdf = file.mimeType === 'application/pdf'
            const thumb = isPdf ? await pdfThumbnail(file.uri) : undefined

            savePhoto(slot.key, {
                uri: file.uri,
                pdfName: isPdf ? file.name : undefined, thumb
            })
            return
        }
        const picked = await pickPhoto()
        if (picked) {
            savePhoto(slot.key, {uri: picked.uri})
        }
    }

    if (!config) return <Text className={styles.reff}>Module Foto tidak dikenali : {moduleKey}</Text>

    // Last page of the flow: complete = every slot has a file, so the data can be sent; otherwise draft.
    const complete = config.slots.every((slot) => photos[slot.key] || saved?.photos[slot.key])

    /**
     * Header + materials first (create or update), then each new photo: for review when complete,
     * else draft. New data: without a connection the rest goes to the offline queue and is sent
     * later in the same order; photos of a record made offline wait for its id there.
     * Editing (`id`) is never queued: it must act on the server's current data.
     */
    async function finish() {
        const input = INPUT_MODULES[moduleKey as InputModule]
        const {token, user} = useAuth.getState()
        if (!input || !token || !user) return
        const module = moduleKey as InputModule
        const label = `${input.title.replace('Tambah ', '')} ${reff}`

        // Every value as text: '' reaches Laravel as null (ConvertEmptyStringsToNull).
        const fields: ModuleFields = {
            reff_id_pelanggan: reff,
            [input.dateField]: params.tanggal ?? '',
            notes: params.notes ?? '',
        }
        for (const field of input.extraFields as ExtraField[]) {
            fields[field.key] = params[field.key] ?? ''
        }
        const materials: Record<string, string> = params.materials ? JSON.parse(params.materials) : {}
        Object.assign(fields, materials)

        // Online only for an edit; a new record may be queued.
        const send = async <T, >(request: NewQueueItem) => id
            ? {queued: false as const, data: await sendOnline<T>(token, user.id, request)}
            : sendOrQueue<T>(token, user.id, request)

        setSending(true)
        try {
            const group = newGroupId(`${module}-${reff}`)
            let recordId: string | number | undefined = id ?? createdId ?? undefined
            let offline = false

            const saved = await send<{ data: { id: number } }>(moduleSaveRequest(module, label, fields, recordId, group))
            if (saved.queued) {
                offline = true
            } else if (recordId === undefined) {
                recordId = saved.data.data.id
                setCreatedId(recordId)
            }

            for (const slot of config.slots) {
                const file = photos[slot.key]
                if (!file || sentSlots.current.has(slot.key)) continue
                const ext = file.pdfName ? 'pdf' : (file.uri.split('.').pop() ?? 'jpg').toLowerCase()
                const request = modulePhotoRequest(module, recordId ?? RECORD_PLACEHOLDER, slot, {
                    uri: file.uri,
                    name: file.pdfName ?? `${reff}_${slot.key}.${ext}`,
                    type: file.pdfName ? 'application/pdf' : `image/${ext === 'jpg' ? 'jpeg' : ext}`,
                }, !complete, label, group)

                if (offline) {
                    await offlineQueue.enqueue(user.id, request)
                } else if ((await send(request)).queued) {
                    // Connection lost halfway: this photo and the rest wait in the queue.
                    offline = true
                }
                sentSlots.current.add(slot.key)
            }

            if (offline) {
                await notify('Tersimpan di HP', 'Tidak ada sinyal. Data disimpan di HP dan dikirim otomatis saat online.')
            } else {
                await Promise.all([
                    queryClient.invalidateQueries({queryKey: ['modules']}),
                    queryClient.invalidateQueries({queryKey: customerKeys.all}),
                ])
                await notify('Berhasil', complete ? 'Data terkirim.' : 'Data tersimpan sebagai draft.')
            }
            router.dismissAll()
        } catch (e) {
            // Validation answers carry only `errors` (no message): show the first field's message.
            const fieldMessage = e instanceof ApiError ? Object.values(e.errors)[0]?.[0] : undefined
            await notify('Gagal', fieldMessage ?? (e instanceof Error ? e.message : 'Terjadi kesalahan.'))
        } finally {
            setSending(false)
        }
    }

    return (
        <ScrollView contentContainerStyle={{padding: 16}}>
            <Stack.Screen options={{title: config.title}}/>
            <VStack space="md">
                <CustomerNameCard name={name} reff={reff}/>
                {
                    config.slots.map((slot) => (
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
                                                    <Image source={{uri: photos[slot.key].uri}}
                                                           contentFit="cover"
                                                           style={{width: "100%", aspectRatio: 4 / 3, borderRadius: 8}}
                                                    />
                                                ) :
                                                saved?.photos[slot.key] ? (
                                                    // Already on the server: Kamera / Upload replaces it.
                                                    <VStack space="xs" className="rounded-md bg-green-50 p-3">
                                                        <HStack space="sm" className="items-center">
                                                            <FontAwesome6 name="circle-check" size={14} color="#15803d"/>
                                                            <Text className="text-sm text-green-800">
                                                                Sudah diunggah · {saved.photos[slot.key].status ?? '-'}
                                                            </Text>
                                                        </HStack>
                                                        {!!saved.photos[slot.key].rejection_reason && (
                                                            <Text className="text-xs text-red-600">
                                                                Ditolak: {saved.photos[slot.key].rejection_reason}
                                                            </Text>
                                                        )}
                                                    </VStack>
                                                ) :
                                                <Text className="text-sm text-slate-400">Belum ada Foto</Text>
                                }
                                <HStack space="sm">
                                    <Button size="sm"
                                            className={styles.half}
                                            onPress={() => setCameraSlot(slot)}
                                    >
                                        <FontAwesome6 name="camera" size={14} color="white"/>
                                        <ButtonText>Kamera</ButtonText>
                                    </Button>
                                    <Button size="sm"
                                            variant="outline"
                                            className={styles.half}
                                            onPress={() => upload(slot)}
                                    >
                                        <FontAwesome6 name="upload" size={14} color="#334155"/>
                                        <ButtonText>Upload</ButtonText>
                                    </Button>
                                    {(!!photos[slot.key] || !!saved?.photos[slot.key]) && (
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
                <Button className={complete ? 'mt-2 h-11 bg-green-600' : 'mt-2 h-11 bg-slate-500'}
                        isDisabled={sending} onPress={() => finish()}>
                    <FontAwesome6 name={complete ? 'paper-plane' : 'floppy-disk'} size={14} color="white"/>
                    <ButtonText>
                        {sending ? 'Mengirim...' : complete ? (id ? 'Simpan Perubahan' : 'Kirim Data') : 'Simpan sebagai Draft'}
                    </ButtonText>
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
                    customerName={name}
                    reff={reff}
                    onConfirm={(uri) => {
                        savePhoto(cameraSlot.key, {uri})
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