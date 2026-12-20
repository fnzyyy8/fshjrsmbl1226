import {VStack} from "@/components/ui/vstack";
import {Text} from "@/components/ui/text";
import {View} from "react-native";
import {Image} from "expo-image";

type Props = {
    label: string;
    officer: string;
    customerName?: string;
    reff?: string;
    time: Date;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function PhotoStamp({label, officer, customerName, reff, time}: Props) {
    const date = `${pad(time.getDate())}/${pad(time.getMonth() + 1)}/${pad(time.getFullYear())}`;
    const clock = `${pad(time.getHours())}:${pad(time.getMinutes())}:${pad(time.getSeconds())}`;

    return (
        <>
            <View className="absolute top-2 right-2 h-12 w-12 items-center justify-center">
                <Image source={require('@/assets/images/jarvis-mark.png')}
                       style={{width: 40, height: 40}}
                       contentFit="contain"
                       accessibilityLabel="Logo JARVIS"
                />
            </View>
            <VStack className="absolute bottom-2 left-2 rounded-md px-3 py-2"
                    style={{backgroundColor: 'rgba(0,0,0,0.4)'}}>
                <Text className={`${styles.label} font-bold`}>Dokumentasi : {label}</Text>
                <Text className={styles.label}>Petugas : {officer}</Text>
                <View className="h-2"/>
                <Text className={styles.label}>Nama Pelanggan : {customerName || '-'}</Text>
                <Text className={styles.label}>ID Reff : {reff || '-'}</Text>
                <Text className={styles.label}>{date} - {clock}</Text>
            </VStack>

        </>)
}

const styles = {
    label: 'text-sm text-white',
}

