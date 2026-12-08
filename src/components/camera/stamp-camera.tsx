import {CameraView, useCameraPermissions} from "expo-camera";
import {useRef, useState} from "react";
import {useLiveClock} from "@/lib/stamp/use-live-clock";
import {useAuth} from "@/stores/auth";
import {VStack} from "@/components/ui/vstack";
import {Text} from "@/components/ui/text";
import {Button, ButtonText} from "@/components/ui/button";
import {View} from "react-native";
import {PhotoStamp} from "@/components/camera/photo-stamp";
import {Image} from "expo-image";
import {HStack} from "@/components/ui/hstack";
import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import {Brand} from "@/constants/brand";
import {GestureDetector, GestureHandlerRootView, usePinchGesture} from "react-native-gesture-handler";

type Props = {
    label: string,
    onConfirm: (uri: string) => void,
}

type Photo = { uri: string; takenAt: Date }

export function StampCamera({label, onConfirm}: Props) {
    const [permission, requestPermission] = useCameraPermissions();
    const camera = useRef<CameraView>(null)
    const now = useLiveClock()
    const {user} = useAuth()
    const officer = user?.full_name || user?.name || ''

    const [ready, setReady] = useState<boolean>(false)
    const [photo, setPhoto] = useState<Photo | null>(null)
    const [zoom, setZoom] = useState<number>(0)
    const zoomRef = useRef(0)
    const zoomStartAt = useRef(0)

    const pinch = usePinchGesture({
        runOnJS: true,
        enabled: !photo,
        onBegin: () => {
            zoomStartAt.current = zoomRef.current
        },
        onUpdate: (event) => {
            const next = Math.min(1, Math.max(0, zoomStartAt.current + (event.scale - 1) * 0.5))

            zoomRef.current = next
            setZoom(next)
        },
    })

    async function takenPhoto() {
        const takenAt = new Date();
        const picture = await camera.current?.takePictureAsync({quality: 0.8})
        if (picture) {
            setPhoto({uri: (picture).uri, takenAt})
        }
    }

    function retake() {
        setPhoto(null)
        setReady(false)
    }

    if (!permission) return null
    if (!permission.granted) {
        return (
            <VStack className="flex-1 items-center justify-center p-6">
                <Text className={`${styles.message} font-bold`}>Izinkan kamera untuk mengambil foto</Text>
                <Button onPress={requestPermission}>
                    <ButtonText>Izinkan Kamera</ButtonText>
                </Button>
            </VStack>
        )
    }
    return (
        <GestureHandlerRootView style={{flex: 1}}>
            <VStack className={styles.screen}>
                <GestureDetector gesture={pinch}>
                    <View className={styles.preview}>
                        {photo ? <Image source={{uri: photo.uri}} style={{flex: 1}} contentFit="cover"/>
                            :
                            <CameraView ref={camera} style={{flex: 1}} facing="back"
                                        onCameraReady={() => setReady(true)} zoom={zoom}/>}
                        <PhotoStamp label={label} officer={officer} time={photo?.takenAt ?? now}/>
                    </View>
                </GestureDetector>
                <VStack className={styles.controls} space="md">
                    <HStack space="md">
                        <Button className={`${styles.half}`} isDisabled={!ready || !!photo} onPress={takenPhoto}>
                            <FontAwesome6 name="camera" size={16} color="white"/>
                        </Button>
                        <Button className={styles.half} isDisabled={!photo} onPress={retake}>
                            <FontAwesome6 name="rotate-left" size={16} color="white"/>
                        </Button>
                    </HStack>
                    <Button style={{backgroundColor: Brand.navy}} isDisabled={!photo}
                            onPress={() => photo && onConfirm(photo.uri)}
                    >
                        <ButtonText className="text-white">Lanjutkan</ButtonText>
                    </Button>
                </VStack>
            </VStack>

        </GestureHandlerRootView>
    )
}

const styles = {
    message: 'text-center text-slate-600',
    screen: 'flex-1 bg-black',
    preview: 'flex-1',
    controls: 'p-4 pb-8',
    half: 'flex-1'
}