/**
 * Extra field on the first step, sent under its backend column name.
 * `picker`: a fixed list of choices that comes from the server (the field's "in:" rule, see
 * domains/modules/options.ts), so it is never written in the app. Otherwise free text, at most
 * `maxLength` characters (50 by default). `required`: the form cannot go on while it is empty.
 */
export type ExtraField = {
    key: string, label: string, placeholder?: string, picker?: boolean, required?: boolean, maxLength?: number
};

/** Rules for a free-text extra field: "<label> wajib diisi" when required. */
export function extraFieldRules(field: ExtraField) {
    return field.required ? {required: `${field.label} wajib diisi`} : undefined
}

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
        // Optional in SrDataController@store (nullable; text max 50 characters), except the
        // operator's name (required here and on the web form, max 100 characters).
        extraFields: [
            {key: 'jenis_tapping', label: 'Jenis Tapping', placeholder: '(Opsional)', picker: true},
            {key: 'merk_brand_mgrt', label: 'Merk MGRT', placeholder: '(Opsional)'},
            {key: 'no_seri_mgrt', label: 'Nomor Seri MGRT', placeholder: '(Opsional)'},
            {key: 'nama_operator', label: 'Nama Operator', placeholder: 'Nama operator yang memasang SR', required: true, maxLength: 100},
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
