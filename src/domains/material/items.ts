export interface MaterialItem {
    key: string,
    label: string,
    unit: 'pcs' | 'm',
    /** Server rule "nullable": may stay empty. Default: required. */
    optional?: boolean,
    /** Server min / max (SkData / SrData::getMaterialValidationRules). Defaults: 0 and 100. */
    min?: number,
    max?: number,
}

export interface MaterialGroup {
    title: string,
    items: MaterialItem[],
}

export const MATERIAL_MODULES = {
    sk: {
        title: 'Material SK',
        groups: [
            {
                title: 'Kompor',
                items: [
                    {key: 'jumlah_tungku', label: 'Jumlah Tungku', unit: 'pcs', optional: true, min: 1, max: 10},
                ]
            },
            {
                title: 'Pipa',
                items: [
                    {key: 'panjang_pipa_gl_medium_m', label: 'Pipa GL medium 1/2"', unit: 'm', max: 1000},
                ]
            },
            {
                title: 'Fitting 1/2"',
                items: [
                    {key: 'qty_elbow_1_2_galvanis', label: 'Elbow galvanis', unit: 'pcs'},
                    {key: 'qty_tee_1_2', label: 'Tee', unit: 'pcs', optional: true},
                    {key: 'qty_sockdraft_galvanis_1_2', label: 'Sockdraft galvanis', unit: 'pcs'},
                    {key: 'qty_double_nipple_1_2', label: 'Double nipple', unit: 'pcs'},
                    {key: 'qty_ball_valve_1_2', label: 'Ball valve', unit: 'pcs'},
                    {key: 'qty_nipel_selang_1_2', label: 'Nipel selang', unit: 'pcs'},
                ]
            },
            {
                title: 'Fitting 3/4" ke 1/2"',
                items: [
                    {key: 'qty_elbow_reduce_3_4_1_2', label: 'Elbow reduce 3/4" x 1/2"', unit: 'pcs'},
                    {key: 'qty_long_elbow_3_4_male_female', label: 'Long elbow 3/4" M-F', unit: 'pcs'},
                ],
            },
            {
                title: 'Aksesori',
                items: [
                    {key: 'qty_klem_pipa_1_2', label: 'Klem pipa 1/2"', unit: 'pcs'},
                    {key: 'qty_seal_tape', label: 'Seal tape', unit: 'pcs'},
                ],
            }
        ],
    },
    // Required counts of SrData::getMaterialValidationRules(). The text fields
    // (jenis_tapping, no_seri_mgrt, merk_brand_mgrt, nama_operator) are on the create page (INPUT_MODULES.sr).
    sr: {
        title: 'Material SR',
        groups: [
            {
                title: 'Tapping dan fitting PE 20 mm',
                items: [
                    {key: 'qty_tapping_saddle', label: 'Tapping saddle', unit: 'pcs'},
                    {key: 'qty_coupler_20mm', label: 'Coupler 20 mm', unit: 'pcs'},
                    {key: 'qty_elbow_90x20', label: 'Elbow 90 x 20 mm', unit: 'pcs'},
                    {key: 'qty_transition_fitting', label: 'Transition fitting', unit: 'pcs'},
                ],
            },
            {
                title: 'Pipa dan casing',
                items: [
                    {key: 'panjang_pipa_pe_20mm_m', label: 'Pipa PE 20 mm', unit: 'm', max: 1000},
                    {key: 'panjang_pipa_galvanize_3_4_m', label: 'Pipa galvanize 3/4"', unit: 'm'},
                    {key: 'panjang_casing_1_inch_m', label: 'Casing 1"', unit: 'm'},
                    {key: 'panjang_pondasi_tiang_sr_m', label: 'Pondasi tiang SR', unit: 'm'},
                ],
            },
            {
                title: 'Fitting 3/4"',
                items: [
                    {key: 'qty_ball_valve_3_4', label: 'Ball valve', unit: 'pcs'},
                    {key: 'qty_double_nipple_3_4', label: 'Double nipple', unit: 'pcs'},
                    {key: 'qty_long_elbow_3_4', label: 'Long elbow', unit: 'pcs'},
                ],
            },
            {
                title: 'MGRT',
                items: [
                    {key: 'qty_regulator_service', label: 'Regulator service', unit: 'pcs'},
                    {key: 'qty_coupling_mgrt', label: 'Coupling MGRT', unit: 'pcs'},
                    {key: 'qty_meter_gas_rumah_tangga', label: 'Meter gas rumah tangga', unit: 'pcs'},
                ],
            },
            {
                title: 'Aksesori',
                items: [
                    {key: 'qty_klem_pipa', label: 'Klem pipa', unit: 'pcs'},
                    {key: 'qty_sealtape', label: 'Seal tape', unit: 'pcs'},
                ],
            },
        ],
    },
} satisfies Record<string, { title: string, groups: MaterialGroup[] }>

export type MaterialModule = keyof typeof MATERIAL_MODULES

/** Form values keyed by backend column name. Kept as text so a half-typed decimal ("4.") survives. */
export type MaterialValues = Record<string, string>

/** Start every count at 0 and every length empty, so the officer has to type the length. */
export function defaultMaterialValues(groups: MaterialGroup[]): MaterialValues {
    const values: MaterialValues = {}
    for (const group of groups) {
        for (const item of group.items) {
            // Empty, not '0': the worker types every amount, so an untouched row is caught as "Wajib diisi".
            values[item.key] = ''
        }
    }
    return values
}