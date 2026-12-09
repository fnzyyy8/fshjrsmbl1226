import PdfThumbnail from 'react-native-pdf-thumbnail'

export async function pdfThumbnail(uri: string): Promise<string | undefined> {
    try {
        const result = await PdfThumbnail.generate(uri, 0, {maxWidth: 800})
        return result.uri
    } catch {
        return undefined
    }
}