import {Stack, useLocalSearchParams} from "expo-router";
import {PHOTO_MODULES, PhotoModule, PhotoSlot} from "@/domains/photos/slots";
import {Text} from "@/components/ui/text";
import {Alert, Modal, ScrollView} from "react-native";
import {VStack} from "@/components/ui/vstack";
import {Card} from "@/components/ui/card";
import {HStack} from "@/components/ui/hstack";
import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import {useState} from "react";
import {pickPhoto} from "@/lib/permissions";
import {Image} from "expo-image";
import {Button, ButtonText} from "@/components/ui/button";
import {StampCamera} from "@/components/camera/stamp-camera";
import * as DocumentPicker from "expo-document-picker";
import {pdfThumbnail} from "@/domains/photos/pdf-thumbnail";
import {CustomerNameCard} from "@/domains/customers/components/customer-name-card";


type SlotFile = { uri: string, pdfName?: string, thumb?: string }


export default function PhotosScreen() {
    const {module: moduleKey, reff, name} = useLocalSearchParams<{ module: string, reff: string, name: string }>()

    const config = PHOTO_MODULES[moduleKey as PhotoModule]

    const [photos, setPhotos] = useState<Record<string, SlotFile>>({})
    const [cameraSlot, setCameraSlot] = useState<PhotoSlot | null>(null)

    function savePhoto(key: string, file: SlotFile) {
        setPhotos((prev) => ({...prev, [key]: file}))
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
    const complete = config.slots.every((slot) => photos[slot.key])

    function finish() {
        // TODO step 7: send header + material + photos (sendOrQueue), status draft or submitted.
        Alert.alert(
            complete ? 'Kirim Data' : 'Simpan sebagai Draft',
            'Pengiriman ke server belum tersambung. Data belum disimpan.',
        )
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
                                </HStack>
                            </VStack>
                        </Card>
                    ))
                }
                <Button className={complete ? 'mt-2 h-11 bg-green-600' : 'mt-2 h-11 bg-slate-500'} onPress={finish}>
                    <FontAwesome6 name={complete ? 'paper-plane' : 'floppy-disk'} size={14} color="white"/>
                    <ButtonText>{complete ? 'Kirim Data' : 'Simpan sebagai Draft'}</ButtonText>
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