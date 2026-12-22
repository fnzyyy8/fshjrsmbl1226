import {Text} from "@/components/ui/text";
import {View} from "react-native";
import {Image} from "expo-image";
import {STAMP_TEMPLATES, type StampInfo, type StampRow, type StampTemplate} from "@/domains/photos/stamps";

type Props = {
    label: string;
    template: StampTemplate;
    info: StampInfo;
    time: Date;
}

// Logos height on the photo; widths follow the images (PGN 1280x374, PGAS 1280x253).
const LOGO_HEIGHT = 28
const ACCENT = '#fac775'
const LINE = 'rgba(255,255,255,0.35)'

// "label : value" rows; the label column has a fixed width so the colons of a block line up.
function Rows({rows, labelWidth, boldFirst}: { rows: StampRow[], labelWidth: number, boldFirst?: boolean }) {
    return rows.map((row, i) => {
        const bold = boldFirst && i === 0 ? 'font-bold' : ''
        return (
            <View key={row.label} className="flex-row">
                <Text className={`${styles.text} ${bold} ${i === 0 && boldFirst ? 'text-white' : 'text-slate-200'}`}
                      style={{width: labelWidth}}>{row.label}</Text>
                <Text className={`${styles.text} ${bold} text-white`}> : </Text>
                <Text className={`${styles.text} ${bold} shrink text-white`}>{row.value}</Text>
            </View>
        )
    })
}

export function PhotoStamp({label, template, info, time}: Props) {
    const {header, rows, boxes, footer} = STAMP_TEMPLATES[template](label, info, time);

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
            <View className="absolute bottom-2 left-0 right-0 items-center">
                <View className="rounded-md px-3 py-2"
                      style={{backgroundColor: 'rgba(0,0,0,0.55)', maxWidth: '96%'}}>
                    <View className="mb-1 pb-1" style={{borderBottomWidth: 0.5, borderBottomColor: LINE}}>
                        <Rows rows={header} labelWidth={96} boldFirst/>
                    </View>
                    <Rows rows={rows} labelWidth={96}/>
                    {!!boxes?.length && (
                        <View className="mt-1.5 flex-row gap-2">
                            {boxes.map((box) => (
                                <View key={box.title} className="flex-1 rounded px-1.5 py-1"
                                      style={{borderWidth: 0.5, borderColor: box.accent ? ACCENT : LINE}}>
                                    <Text className={`${styles.text} font-bold`} style={{color: ACCENT}}>{box.title}</Text>
                                    <Rows rows={box.rows} labelWidth={50}/>
                                </View>
                            ))}
                        </View>
                    )}
                    {!!footer && <Text className={`${styles.text} mt-0.5 text-white`}>{footer}</Text>}
                </View>
            </View>
        </>)
}

const styles = {
    text: 'text-xs',
}
