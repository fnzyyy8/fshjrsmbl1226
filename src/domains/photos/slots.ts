import type {StampTemplate} from "@/domains/photos/stamps";

// stamp: template of the camera stamp (domains/photos/stamps.ts), "default" when left out; false = none.
export type PhotoSlot = { key: string, label: string, stamp?: false | StampTemplate, pdf?: boolean };

/** Keys = slot_type in aergas config/aergas_photos.php (modules.SK / SR / GAS_IN). */
export const PHOTO_MODULES = {
    sk: {
        title: 'Dokumentasi SK',
        slots: [
            {key: 'pneumatic_start', label: 'Pneumatic SK Start', stamp: 'pneumatic_start'},
            {key: 'pneumatic_finish', label: 'Pneumatic SK Finish', stamp: 'pneumatic_finish'},
            {key: 'valve', label: 'Valve SK'},
            {key: 'isometrik_scan', label: 'Scan Isometrik SK (tertandatangan)', stamp: false, pdf: true},
        ]
    },
    sr: {
        title: 'Dokumentasi SR',
        slots: [
            {key: 'pneumatic_start', label: 'Pneumatic SR Start', stamp: 'pneumatic_start'},
            {key: 'pneumatic_finish', label: 'Pneumatic SR Finish', stamp: 'pneumatic_finish'},
            {key: 'jenis_tapping', label: 'Jenis Tapping'},
            {key: 'mgrt', label: 'MGRT'},
            {key: 'pondasi', label: 'Pondasi'},
            {key: 'isometrik_scan', label: 'Scan Isometrik SR (tertandatangan)', stamp: false, pdf: true},
        ]
    },
    'gas-in': {
        title: 'Dokumentasi Gas In',
        slots: [
            {key: 'foto_bubble_test', label: 'Bubble Test (Uji Kebocoran)'},
            {key: 'foto_regulator', label: 'Regulator Service'},
            {key: 'foto_kompor_menyala', label: 'Kompor Menyala'},
        ]
    },
} satisfies Record<string, { title: string, slots: PhotoSlot[] }>

export type PhotoModule = keyof typeof PHOTO_MODULES
