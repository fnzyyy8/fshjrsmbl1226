import {Image} from 'expo-image';
import {useEffect, useState} from 'react';
import {ActivityIndicator, Pressable, View} from 'react-native';

import {Text} from '@/components/ui/text';
import {Brand} from '@/constants/brand';
import {type PdfPage, pdfPages} from '@/domains/photos/pdf-thumbnail';

type Props = {
    /** Local file:// URI of the PDF (works offline). */
    uri: string;
    /** Tap on a page, e.g. to open the PDF in the phone's viewer to zoom in. */
    onPressPage?: () => void;
};

/**
 * Every page of a local PDF shown inside the app, one under the other (react-native-pdf-thumbnail
 * renders them to images; no extra package). Put it in a ScrollView.
 */
export function PdfPages({uri, onPressPage}: Props) {
    // Pages of the PDF that was rendered last; another uri shows the spinner until its pages are ready.
    const [rendered, setRendered] = useState<{ uri: string, pages: PdfPage[] | null }>({uri: '', pages: null});

    useEffect(() => {
        let cancelled = false;
        pdfPages(uri)
            .then((pages) => !cancelled && setRendered({uri, pages}))
            .catch(() => !cancelled && setRendered({uri, pages: null}));
        return () => {
            cancelled = true;
        };
    }, [uri]);

    if (rendered.uri !== uri) {
        return (
            <View className="items-center justify-center gap-2 py-10">
                <ActivityIndicator color={Brand.navy}/>
                <Text size="sm" className="text-slate-500">Menyiapkan halaman dokumen…</Text>
            </View>
        );
    }
    if (!rendered.pages?.length) {
        return <Text size="sm" className="py-4 text-center text-slate-500">Dokumen tidak bisa ditampilkan.</Text>;
    }

    const total = rendered.pages.length;
    return (
        <View className="gap-3">
            {rendered.pages.map((page, i) => (
                <Pressable key={page.uri} onPress={onPressPage} disabled={!onPressPage}
                           accessibilityLabel={`Halaman ${i + 1} dari ${total}`}>
                    <Image source={{uri: page.uri}} contentFit="contain"
                           style={{width: '100%', aspectRatio: page.width / page.height}}
                           className="rounded-md border border-slate-200 bg-white"/>
                    <Text size="xs" className="mt-1 text-center text-slate-400">Halaman {i + 1} / {total}</Text>
                </Pressable>
            ))}
        </View>
    );
}
