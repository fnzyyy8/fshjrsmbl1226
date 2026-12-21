import {CameraView, useCameraPermissions} from "expo-camera";
import {type ComponentRef, useEffect, useRef, useState} from "react";
import * as ScreenOrientation from 'expo-screen-orientation';
import {useLiveClock} from "@/lib/stamp/use-live-clock";
import {useAuth} from "@/stores/auth";
import {VStack} from "@/components/ui/vstack";
import {Text} from "@/components/ui/text";
import {Button, ButtonText} from "@/components/ui/button";
import {useWindowDimensions, View} from "react-native";
import {PhotoStamp} from "@/components/camera/photo-stamp";
import {Image} from "expo-image";
import {HStack} from "@/components/ui/hstack";
import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import {Brand} from "@/constants/brand";
import {GestureDetector, GestureHandlerRootView, usePinchGesture} from "react-native-gesture-handler";
import {useSafeAreaInsets} from "react-native-safe-area-context";
import {captureRef} from "react-native-view-shot";
import {notify} from "@/lib/dialog";
import type {StampInfo, StampTemplate} from "@/domains/photos/stamps";


type Props = {
    label: string,
    // Template of the stamp (domains/photos/stamps.ts); false = a plain photo.
    stamp?: false | StampTemplate,
    // What the stamp prints besides the officer (the signed-in account).
    info: Omit<StampInfo, 'officer'>,
    // takenAt: when the shutter was pressed (the time on the stamp).
    onConfirm: (uri: string, takenAt: Date) => void,
}

type Photo = { uri: string; takenAt: Date, width: number, height: number }

export function StampCamera({label, stamp = 'default', info, onConfirm}: Props) {
    const [permission, requestPermission] = useCameraPermissions();
    const camera = useRef<CameraView>(null)
    const now = useLiveClock()
    const {user} = useAuth()
    const officer = user?.full_name || user?.name || ''
    const {width, height} = useWindowDimensions()
    const landscape = width > height
    const insets = useSafeAreaInsets()


    useEffect(() => {
        // Android SCREEN_ORIENTATION_FULL_SENSOR (10) : follow the phone's sensor, upright
        void ScreenOrientation.lockPlatformAsync({screenOrientationConstantAndroid: 10})
        return () => {
            void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP)
        }
    }, [])

    const [ready, setReady] = useState<boolean>(false)
    const [photo, setPhoto] = useState<Photo | null>(null)
    const frameRatio = photo ? photo.width / photo.height : (landscape ? 4 / 3 : 3 / 4);
    const [zoom, setZoom] = useState<number>(0)
    const zoomRef = useRef(0)
    const frame = useRef<ComponentRef<typeof View>>(null)
    const [saving, setSaving] = useState<boolean>(false)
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
        try {
            const picture = await camera.current?.takePictureAsync({quality: 0.8})
            if (picture) {
                setPhoto({uri: (picture).uri, takenAt, width: picture.width, height: picture.height})
            }
        } catch {
            // expo-camera rejects with "Failed to capture image" (camera busy or not ready yet).
            void notify('Gagal mengambil foto', 'Tunggu sebentar, lalu tekan tombol kamera lagi.')
        }
    }

    function retake() {
        setPhoto(null)
        setReady(false)
    }

    async function confirm() {
        if (!photo) return
        if (!stamp) {
            onConfirm(photo.uri, photo.takenAt)
            return
        }

        setSaving(true)
        try {
            const uri = await captureRef(frame, {format: 'jpg', quality: 0.8})
            onConfirm(uri, photo.takenAt)
        } catch {
            void notify('Gagal Menyimpan foto', 'Coba tekan lanjutkan lagi')
        } finally {
            setSaving(false)
        }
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
            <VStack className={landscape ? styles.screenLandscape : styles.screen}>
                <GestureDetector gesture={pinch}>
                    <View className={styles.preview}>
                        <View ref={frame}
                              collapsable={false}
                              className={styles.frame}
                              style={landscape ? {height: '100%', aspectRatio: frameRatio} :
                                  {
                                      width: '100%',
                                      aspectRatio: frameRatio
                                  }}>
                            {photo ? <Image source={{uri: photo.uri}} style={{flex: 1}} contentFit="cover"/> :
                                <CameraView ref={camera}
                                            style={{flex: 1}}
                                            facing="back"
                                            ratio="4:3"
                                            onCameraReady={() => setReady(true)} zoom={zoom}/>}
                            {stamp && <PhotoStamp label={label} template={stamp} info={{...info, officer}}
                                                  time={photo?.takenAt ?? now}/>}
                        </View>
                    </View>
                </GestureDetector>
                <VStack
                    className={landscape ? styles.controlsLandscape : styles.controls}
                    space="md"
                    style={{paddingRight: insets.right + 16, paddingBottom: insets.bottom + 16}}
                >
                    <HStack space="md">
                        <Button className={`${styles.half}`}
                                isDisabled={!ready || !!photo}
                                onPress={takenPhoto}>
                            <FontAwesome6 name="camera" size={16} color="white"/>
                        </Button>
                        <Button className={styles.half}
                                isDisabled={!photo}
                                onPress={retake}>
                            <FontAwesome6 name="rotate-left" size={16} color="white"/>
                        </Button>
                    </HStack>
                    <Button style={{backgroundColor: Brand.navy}}
                            isDisabled={!photo || saving}
                            onPress={confirm}
                    >
                        <ButtonText className="text-white">{saving ? 'Menyimpan...' : 'Lanjutkan'}</ButtonText>
                    </Button>
                </VStack>
            </VStack>

        </GestureHandlerRootView>
    )
}

const styles = {
    message: 'text-center text-slate-600',
    screen: 'flex-1 bg-black',
    screenLandscape: 'flex-1 flex-row bg-black',
    preview: 'flex-1 items-center justify-center overflow-hidden',
    frame: 'overflow-hidden',
    controls: 'p-4',
    controlsLandscape: 'w-60 justify-center p-4',
    half: 'flex-1',
}