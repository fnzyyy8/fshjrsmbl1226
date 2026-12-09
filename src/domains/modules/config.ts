/**
 * Extra field on the first step, sent under its backend column name.
 * `picker`: a fixed list of choices that comes from the server (the field's "in:" rule, see
 * domains/modules/options.ts), so it is never written in the app. Otherwise free text.
 */
export type ExtraField = { key: string, label: string, placeholder?: string, picker?: boolean };

/**
 * Input modules that have a form in the app. The key is the API slug (POST /sk, /sr, /gas-in),
 * also used in the app routes: /create/sk, /material/sk, /photos/sk.
 */
export const INPUT_MODULES = {
    sk: {
        title: 'Tambah SK',
        // Date column of the module table, as SkDataController@store validates it.
        dateField: 'tanggal_instalasi',
        dateLabel: 'Tanggal Instalasi',
        hasMaterial: true,
        extraFields: [],
    },
    sr: {
        title: 'Tambah SR',
        dateField: 'tanggal_pemasangan',
        dateLabel: 'Tanggal Pemasangan',
        hasMaterial: true,
        // Optional in SrDataController@store (nullable; text max 50 characters).
        extraFields: [
            {key: 'jenis_tapping', label: 'Jenis Tapping', placeholder: '(Opsional)', picker: true},
            {key: 'merk_brand_mgrt', label: 'Merk MGRT', placeholder: '(Opsional)'},
            {key: 'no_seri_mgrt', label: 'Nomor Seri MGRT', placeholder: '(Opsional)'},
        ],
    },
    'gas-in': {
        title: 'Tambah Gas In',
        dateField: 'tanggal_gas_in',
        dateLabel: 'Tanggal Gas In',
        // Gas In has no material counts: the form goes straight to the photos.
        hasMaterial: false,
        extraFields: [],
    },
} satisfies Record<string, {
    title: string, dateField: string, dateLabel: string, hasMaterial: boolean, extraFields: ExtraField[]
}>

export type InputModule = keyof typeof INPUT_MODULES

/** User module key (from the login response, e.g. "gas_in") → app/API slug ("gas-in"). */
export function inputModuleOf(userModuleKey: string): InputModule | null {
    const slug = userModuleKey.replace('_', '-')
    return slug in INPUT_MODULES ? slug as InputModule : null
}

/** Values of the first step: customer, date and notes. The date goes out under the module's dateField. */
export type ModuleFormValues = {
    reff_id_pelanggan: string;
    tanggal: string;
    notes: string;
    /** The module's extraFields, by backend column name. */
    extra: Record<string, string>;
}
