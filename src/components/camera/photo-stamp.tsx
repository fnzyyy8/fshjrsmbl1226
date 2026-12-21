import {VStack} from "@/components/ui/vstack";
import {Text} from "@/components/ui/text";
import {View} from "react-native";
import {Image} from "expo-image";
import {STAMP_TEMPLATES, type StampInfo, type StampTemplate} from "@/domains/photos/stamps";

type Props = {
    label: string;
    template: StampTemplate;
    info: StampInfo;
    time: Date;
}

// Logos height on the photo; widths follow the images (PGN 1280x374, PGAS 1280x253).
const LOGO_HEIGHT = 28

export function PhotoStamp({label, template, info, time}: Props) {
    const {lines, footer} = STAMP_TEMPLATES[template](label, info, time);
    // Long stamps (pneumatic) use smaller text, so they cover less of the photo.
    const size = lines.length > 6 ? 'text-xs' : 'text-sm';

    return (
        <>
            <View className="absolute top-2 left-2">
                <Image source={require('@/assets/images/company-icon/pgn-icon.png')}
                       style={{height: LOGO_HEIGHT, aspectRatio: 1280 / 374}}
                       contentFit="contain"
                       accessibilityLabel="Logo PGN"
                />
            </View>
            <View className="absolute top-2 right-2">
                <Image source={require('@/assets/images/company-icon/pgas-icon.png')}
                       style={{height: LOGO_HEIGHT, aspectRatio: 1280 / 253}}
                       contentFit="contain"
                       accessibilityLabel="Logo PGAS"
                />
            </View>
            <VStack className="absolute bottom-2 left-2 rounded-md px-3 py-2"
                    style={{backgroundColor: 'rgba(0,0,0,0.4)'}}>
                {lines.map((line) => (
                    <View key={line.label}>
                        {line.gapBefore && <View className="h-2"/>}
                        <Text className={`${size} ${styles.label} ${line.bold ? 'font-bold' : ''}`}>{line.label} : {line.value}</Text>
                    </View>
                ))}
                <Text className={`${size} ${styles.label}`}>{footer}</Text>
            </VStack>
        </>)
}

const styles = {
    label: 'text-white',
}
