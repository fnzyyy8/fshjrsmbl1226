import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import {useQuery} from "@tanstack/react-query";
import {File, Paths} from "expo-file-system";
import {Image} from "expo-image";

import {HStack} from "@/components/ui/hstack";
import {Text} from "@/components/ui/text";
import {VStack} from "@/components/ui/vstack";
import {pdfThumbnail} from "@/domains/photos/pdf-thumbnail";
import {API_BASE_URL} from "@/services/api";

type SavedPhoto = { url: string | null, status: string | null, rejection_reason?: string | null }

/**
 * The server sends a full URL or a path under /storage. A local server (development) builds its
 * URLs from APP_URL=http://localhost:8000, which on the phone is the phone itself: such a URL is
 * pointed at the server the app talks to (API_BASE_URL, the laptop's IP).
 */
function absoluteUrl(url: string): string {
    const local = url.match(/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(\/.*)?$/i)
    if (local) return `${API_BASE_URL}${local[1] ?? ''}`
    return /^https?:\/\//i.test(url) ? url : `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`
}

function fileName(url: string): string {
    return decodeURIComponent(url.split('?')[0].split('/').pop() ?? 'dokumen.pdf')
}

/**
 * Downloads a PDF that is already on the server into the cache and renders its first page,
 * the same thumbnail a freshly picked PDF gets. Null when it cannot be rendered.
 */
async function savedPdfThumbnail(url: string): Promise<string | null> {
    const target = new File(Paths.cache, `saved-${fileName(url).replace(/[^\w.-]/g, '_')}`)
    const file = await File.downloadFileAsync(url, target, {idempotent: true})
    return (await pdfThumbnail(file.uri)) ?? null
}

/**
 * A photo or PDF already uploaded for this slot, shown when an existing record is edited.
 * Kamera / Upload still replaces it. `imageOnly`: the page shows the status itself.
 */
export function SavedPhotoPreview({photo, imageOnly}: { photo: SavedPhoto, imageOnly?: boolean }) {
    const url = photo.url ? absoluteUrl(photo.url) : null
    const isPdf = !!url && /\.pdf$/i.test(url.split('?')[0])

    const {data: thumb} = useQuery({
        queryKey: ['saved-pdf-thumbnail', url],
        queryFn: () => savedPdfThumbnail(url as string),
        enabled: isPdf,
        staleTime: Infinity,
        retry: 1,
    })

    return (
        <VStack space="xs">
            {url && !isPdf && (
                // contain: "cover" cut a portrait photo's top and bottom, where the stamp and the logo are.
                <Image source={{uri: url}}
                       contentFit="contain"
                       style={{width: "100%", aspectRatio: 4 / 3, borderRadius: 8, backgroundColor: "#f1f5f9"}}
                />
            )}
            {isPdf && (thumb ? (
                <VStack space="xs">
                    <Image source={{uri: thumb}}
                           contentFit="contain"
                           style={{width: "100%", aspectRatio: 4 / 3, borderRadius: 8, backgroundColor: "#f1f5f9"}}
                    />
                    <Text className="text-xs text-slate-500" numberOfLines={1}>{fileName(url)}</Text>
                </VStack>
            ) : (
                <HStack space="sm" className="items-center rounded-md bg-slate-100 p-3">
                    <FontAwesome6 name="file-pdf" size={20} color="#dc2626"/>
                    <Text className="text-xs text-slate-500" numberOfLines={1}>{fileName(url)}</Text>
                </HStack>
            ))}
            {!imageOnly && <HStack space="sm" className="items-center">
                <FontAwesome6 name="circle-check" size={14} color="#15803d"/>
                <Text className="text-sm text-green-800">Sudah diunggah · {photo.status ?? '-'}</Text>
            </HStack>}
            {!imageOnly && !!photo.rejection_reason && (
                <Text className="text-xs text-red-600">Ditolak: {photo.rejection_reason}</Text>
            )}
        </VStack>
    )
}
