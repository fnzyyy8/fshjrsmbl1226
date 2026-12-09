export type PhotoSlot = { key: string, label: string, stamp?: boolean, pdf?: boolean };

export const PHOTO_MODULES = {
    sk: {
        title: 'Dokumentasi SK',
        slots: [
            {key: 'pneumatic_start', label: 'Pneumatic SK Start'},
            {key: 'pneumatic_finish', label: 'Pneumatic SK Finish'},
            {key: 'valve', label: 'Valve SK'},
            {key: 'isometrik_scan', label: 'Scan Isometrik SK (tertandatangan)', stamp: false, pdf: true},
        ]
    }
} satisfies Record<string, { title: string, slots: PhotoSlot[] }>

export type PhotoModule = keyof typeof PHOTO_MODULES
