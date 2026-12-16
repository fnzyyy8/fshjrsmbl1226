import {PHOTO_MODULES, type PhotoModule, type PhotoSlot} from '@/domains/photos/slots';

/**
 * Where the SK / SR isometric comes from (aergas HasIsometricSource, column isometric_source):
 * - aplikasi: drawn in the isometric editor of the web app; the scan photo is not needed.
 * - gambar: an image of the drawing in the isometrik_scan slot (no PDF): a camera photo or a
 *   gallery image.
 * - scan: a PDF scan of the paper drawing in the isometrik_scan slot (aergas uploadMimes: pdf only).
 * Gambar and scan need no digital signature. Empty = records from before the choice.
 */
export type IsometricSource = 'aplikasi' | 'gambar' | 'scan';

export const ISOMETRIC_WEB_MESSAGE = 'Silakan menggunakan aplikasi web untuk membuat gambar isometrik.';

export const ISOMETRIC_SOURCES: { label: string, value: IsometricSource }[] = [
    {label: 'Berdasarkan Aplikasi (Editor Isometrik Web)', value: 'aplikasi'},
    {label: 'Foto / Gambar (Kamera atau Galeri)', value: 'gambar'},
    {label: 'Upload Hasil Scan (PDF)', value: 'scan'},
];

/** What the photos page asks for, by source; shown under the picker. */
export const ISOMETRIC_SOURCE_HINTS: Record<IsometricSource, string> = {
    aplikasi: ISOMETRIC_WEB_MESSAGE,
    gambar: 'Foto gambar isometrik dengan kamera atau pilih dari galeri di halaman foto. Tidak perlu tanda tangan digital.',
    scan: 'Upload file PDF hasil scan gambar isometrik di halaman foto. Tidak perlu tanda tangan digital.',
};

/** Photo slot that holds an uploaded isometric (image or scan). */
export const ISOMETRIC_SLOT = 'isometrik_scan';

export function isometricSourceLabel(source: string | null | undefined): string | null {
    return ISOMETRIC_SOURCES.find((s) => s.value === source)?.label ?? null;
}

/**
 * The module's photo slots as the chosen source wants them: "aplikasi" drops the isometric slot
 * (the drawing is made on the web), "gambar" takes images only. Other modules are unchanged.
 */
export function photoSlotsFor(module: PhotoModule, source: string | null | undefined): PhotoSlot[] {
    const name = module.toUpperCase();
    return PHOTO_MODULES[module].slots.flatMap((slot: PhotoSlot): PhotoSlot[] => {
        if (slot.key !== ISOMETRIC_SLOT) return [slot];
        if (source === 'aplikasi') return [];
        if (source === 'gambar') return [{...slot, label: `Gambar Isometrik ${name}`, pdf: false}];
        if (source === 'scan') return [{...slot, label: `Scan Isometrik ${name} (PDF)`}];
        return [slot];
    });
}
