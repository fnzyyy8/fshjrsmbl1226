import PdfThumbnail from 'react-native-pdf-thumbnail'

export type PdfPage = { uri: string, width: number, height: number }

/** Every page as a JPEG (in the cache folder), for showing a whole PDF inside the app. Throws when unreadable. */
export async function pdfPages(uri: string, maxWidth = 1400): Promise<PdfPage[]> {
    return PdfThumbnail.generateAllPages(uri, {maxWidth, quality: 85})
}

export async function pdfThumbnail(uri: string): Promise<string | undefined> {
    try {
        const result = await PdfThumbnail.generate(uri, 0, {maxWidth: 800})
        return result.uri
    } catch {
        return undefined
    }
}