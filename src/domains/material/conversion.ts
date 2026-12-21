import type {MaterialItem, MaterialValues} from "@/domains/material/items";

// SK conversion appliances of the customer's project (kompor, water heater, ...): set on the web
// project page, sent by GET /customers/validate-reff (new SK) and GET /sk/{id}/detail (edit).
// The counts go back as konversi[kode] with the SK data; empty = the appliance is not there.

export type ConversionItem = {
    kode: string,
    nama: string,
    satuan: string,
    // Saved count; null = not filled.
    jumlah: number | null,
}

// Form key of an appliance: react-hook-form reads "konversi[kode]" as a nested path, so the form
// uses a flat key and toApiMaterials() turns it into the field name the server expects.
const PREFIX = 'konversi__'

export function conversionKey(kode: string): string {
    return `${PREFIX}${kode}`
}

// Material rows of the appliances: whole numbers 0-100, optional (server: SkConversionService::rules).
export function conversionMaterialItems(items: ConversionItem[]): MaterialItem[] {
    return items.map((item) => ({
        key: conversionKey(item.kode),
        label: `${item.nama} (${item.satuan})`,
        unit: 'pcs',
        optional: true,
        min: 0,
        max: 100,
    }))
}

// Form values → request fields: konversi__kompor becomes konversi[kompor] (sent as form data).
export function toApiMaterials(values: MaterialValues): MaterialValues {
    return Object.fromEntries(Object.entries(values).map(([key, value]) => [
        key.startsWith(PREFIX) ? `konversi[${key.slice(PREFIX.length)}]` : key,
        value,
    ]))
}
