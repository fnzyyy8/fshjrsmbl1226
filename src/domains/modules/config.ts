/**
 * Extra field on the first step, sent under its backend column name.
 * `picker`: a fixed list of choices that comes from the server (the field's "in:" rule, see
 * domains/modules/options.ts), so it is never written in the app. Otherwise free text, at most
 * `maxLength` characters (50 by default). `required`: the form cannot go on while it is empty.
 * `kind`: "month" is typed as MM/YYYY and sent as YYYY-MM; "decimal" takes a number (a comma
 * is sent as a dot); "integer" takes a whole number.
 */
export type ExtraField = {
    key: string, label: string, placeholder?: string, picker?: boolean, required?: boolean, maxLength?: number,
    kind?: 'month' | 'decimal' | 'integer',
};

const MONTH_INPUT = /^(0[1-9]|1[0-2])\/(\d{4})$/
const DECIMAL_INPUT = /^-?\d+([.,]\d+)?$/
const INTEGER_INPUT = /^\d+$/

/** Rules for a free-text extra field: "<label> wajib diisi" when required, and the format of its kind. */
export function extraFieldRules(field: ExtraField) {
    return {
        required: field.required ? `${field.label} wajib diisi` : false,
        validate: (value: unknown) => {
            const text = String(value ?? '').trim()
            if (!text) return true
            if (field.kind === 'month' && !MONTH_INPUT.test(text)) return 'Isi bulan/tahun, mis. 12/2026'
            if (field.kind === 'decimal' && !DECIMAL_INPUT.test(text)) return 'Isi angka, mis. 12,5'
            if (field.kind === 'integer' && !INTEGER_INPUT.test(text)) return 'Isi angka bulat, mis. 15'
            return true
        },
    }
}

/** Keyboard of a free-text extra field: numbers for "month", "decimal" and "integer". */
export function extraFieldKeyboard(field: ExtraField): 'default' | 'numbers-and-punctuation' | 'decimal-pad' | 'number-pad' {
    if (field.kind === 'month') return 'numbers-and-punctuation'
    if (field.kind === 'integer') return 'number-pad'
    return field.kind === 'decimal' ? 'decimal-pad' : 'default'
}

/** The value typed in the form as the server stores it (MM/YYYY → YYYY-MM, 12,5 → 12.5). */
export function extraToApi(field: ExtraField, value: string): string {
    const text = value.trim()
    const month = MONTH_INPUT.exec(text)
    if (field.kind === 'month' && month) return `${month[2]}-${month[1]}`
    if (field.kind === 'decimal') return text.replace(',', '.')
    return text
}

/** A saved value as the form shows it (YYYY-MM → MM/YYYY). */
export function extraFromApi(field: ExtraField, value: string | number | null | undefined): string {
    const text = value === null || value === undefined ? '' : String(value)
    const month = /^(\d{4})-(\d{2})$/.exec(text)
    return field.kind === 'month' && month ? `${month[2]}/${month[1]}` : text
}

// SK / SR pneumatic test, required (HasPneumaticTest::pneumaticRules on the server); printed on the
// pneumatic photo stamps (domains/photos/stamps.ts).
const PNEUMATIC_FIELDS: ExtraField[] = [
    {key: 'tekanan_uji', label: 'Tekanan Uji (bar)', placeholder: 'mis. 2,5', kind: 'decimal', required: true, maxLength: 7},
    {key: 'holding_time', label: 'Holding Time (menit)', placeholder: 'mis. 15', kind: 'integer', required: true, maxLength: 4},
]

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
        // Isometric source picker on the first step (domains/modules/isometric.ts).
        isometric: true,
        extraFields: PNEUMATIC_FIELDS,
    },
    sr: {
        title: 'Tambah SR',
        dateField: 'tanggal_pemasangan',
        dateLabel: 'Tanggal Pemasangan',
        hasMaterial: true,
        isometric: true,
        // Optional in SrDataController@store (nullable; text max 50 characters), except the
        // operator's name (required here and on the web form, max 100 characters).
        extraFields: [
            {key: 'jenis_tapping', label: 'Jenis Tapping', placeholder: '(Opsional)', picker: true},
            {key: 'merk_brand_mgrt', label: 'Merk MGRT', placeholder: '(Opsional)'},
            {key: 'no_seri_mgrt', label: 'Nomor Seri MGRT', placeholder: '(Opsional)'},
            {key: 'nama_operator', label: 'Nama Operator', placeholder: 'Nama operator yang memasang SR', required: true, maxLength: 100},
            ...PNEUMATIC_FIELDS,
        ],
    },
    'gas-in': {
        title: 'Tambah Gas In',
        dateField: 'tanggal_gas_in',
        dateLabel: 'Tanggal Gas In',
        // Gas In has no material counts: the form goes straight to the photos.
        hasMaterial: false,
        isometric: false,
        // Gas meter readings, all optional (GasInData::meterRules on the server).
        extraFields: [
            {key: 'awal_kalibrasi', label: 'Awal Kalibrasi (bulan/tahun)', placeholder: '12/2026', kind: 'month', maxLength: 7},
            {key: 'stand_meter_awal', label: 'Stand Meter Awal (m³)', placeholder: '(Opsional)', kind: 'decimal', maxLength: 15},
            {key: 'tekanan', label: 'Tekanan (mbar)', placeholder: '(Opsional)', kind: 'decimal', maxLength: 10},
            {key: 'suhu', label: 'Suhu (°C)', placeholder: '(Opsional)', kind: 'decimal', maxLength: 7},
        ],
    },
} satisfies Record<string, {
    title: string, dateField: string, dateLabel: string, hasMaterial: boolean, isometric: boolean, extraFields: ExtraField[]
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
    /** SK / SR: aplikasi | gambar | scan (domains/modules/isometric.ts). */
    isometric_source?: string;
}
