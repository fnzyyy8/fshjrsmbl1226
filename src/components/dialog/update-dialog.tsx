import {useAppVersion} from "@/lib/version/use-app-version";
import {useEffect, useState} from "react";
import {secureStorage} from "@/storage/secure-storage";
import {Linking, Modal, Pressable, Text, View} from "react-native";
import {notify} from "@/lib/dialog";
import {Brand} from "@/constants/brand";

const SNOOZE_KEY = 'jars.update.snoozed'
const snoozeMark = (version: string | null) => `${version} ${new Date().toDateString()}`;

export function UpdateDialog() {
    const version = useAppVersion()
    const [snoozed, setSnoozed] = useState<string | null>();

    useEffect(() => {
        secureStorage.get(SNOOZE_KEY).then(setSnoozed).catch(() => setSnoozed(null));
    }, []);

    if (!version || version.status === 'none' || snoozed === undefined) return null;

    const {current, info} = version;
    const required = version.status === 'required';
    if (!required && snoozed === snoozeMark(info.latest_version)) return null;

    function snooze() {
        if (required) return;
        const mark = snoozeMark(info.latest_version);
        setSnoozed(mark);
        secureStorage.set(SNOOZE_KEY, mark).catch(() => {
        })
    }

    function download() {
        if (!info.download_url) return;
        Linking.openURL(info.download_url)
            .then(snooze)
            .catch(() => notify('Gagal Membuka link', 'Coba lagi sebentar lagi.'))
    }

    return (
        <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={snooze}>
            <View className="flex-1 items-center justify-center p-6" style={{backgroundColor: 'rgba(17, 24, 39, 0.6)'}}>
                <View className="w-full max-w-sm rounded-2xl bg-white p-5" accessibilityViewIsModal>
                    <Text className="text-lg font-bold text-slate-900">Versi baru tersedia</Text>
                    <Text className="mt-1 text-sm text-slate-500">
                        Versi {info.latest_version} (terpasang {current})
                    </Text>
                    {!!info.notes && <Text className="mt-3 text-sm text-slate-700">{info.notes}</Text>}
                    <Text className="mt-3 text-sm text-slate-700">
                        Pasang langsung di atas aplikasi lama. Jangan hapus aplikasi lama, agar data yang belum terkirim
                        tidak hilang.
                    </Text>
                    <View className="mt-5 flex-row justify-end gap-3">
                        {!required && (
                            <Pressable onPress={snooze} accessibilityRole="button" className="px-4 py-2.5">
                                <Text className="text-sm font-semibold text-slate-500">Nanti</Text>
                            </Pressable>
                        )}
                        <Pressable onPress={download} accessibilityRole="button" className="rounded-lg px-5 py-2.5"
                                   style={{backgroundColor: Brand.green}}>
                            <Text className="text-sm font-semibold text-white">Unduh</Text>
                        </Pressable>
                    </View>
                </View>
            </View>
        </Modal>
    );
}

