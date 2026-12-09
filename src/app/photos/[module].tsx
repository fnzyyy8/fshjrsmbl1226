import {Stack, useLocalSearchParams} from "expo-router";
import {PHOTO_MODULES, PhotoModule, PhotoSlot} from "@/domains/photos/slots";
import {Text} from "@/components/ui/text";
import {Modal, ScrollView} from "react-native";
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

type SlotFile = { uri: string, pdfName?: string }


export default function PhotosScreen() {
    const {module: moduleKey, reff} = useLocalSearchParams<{ module: string, reff: string }>()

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

            savePhoto(slot.key, {uri: file.uri, pdfName: file.mimeType === 'application/pdf' ? file.name : undefined})
            return
        }
        const picked = await pickPhoto()
        if (picked) {
            savePhoto(slot.key, {uri: picked.uri})
        }
    }

    if (!config) return <Text className={styles.reff}>Module Foto tidak dikenali : {moduleKey}</Text>

    return (
        <ScrollView contentContainerStyle={{padding: 16}}>
            <Stack.Screen options={{title: config.title}}/>
            <VStack space="md">
                <Text className={styles.reff}>Reff ID : {reff}</Text>
                {
                    config.slots.map((slot) => (
                        <Card key={slot.key} className="p-4">
                            <VStack space="sm">
                                <Text className="font-semibold text-slate-800">{slot.label}</Text>
                                {
                                    photos[slot.key]?.pdfName ?
                                        (<HStack>
                                            <FontAwesome6 name="file-pdf" size={20} color="#dc2626"/>
                                            <Text className="flex-1 text-sm" numberOfLines={1}>
                                                {photos[slot.key].pdfName}
                                            </Text>
                                        </HStack>) :
                                        photos[slot.key] ?
                                            (<Image source={{uri: photos[slot.key].uri}} contentFit="cover"
                                                    style={{width: "100%", aspectRatio: 4 / 3, borderRadius: 8}}/>) :
                                            (<Text>Belum ada foto</Text>)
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