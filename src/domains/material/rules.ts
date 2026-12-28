import type {MaterialItem} from "@/domains/material/items";

/** A plain decimal such as "4" or "4.5". The comma from an Indonesian keyboard is turned into a dot on input. */
function isDecimal(text: string) {
    return /^\d+(\.\d+)?$/.test(text)
}

/**
 * One material amount: true, or what is wrong with it. Same rules as SkData /
 * SrData::getMaterialValidationRules() on the server (whole numbers for pcs, decimals for m).
 */
export function checkMaterial(item: MaterialItem, value: string | undefined): true | string {
    const isLength = item.unit === 'm'
    const min = item.min ?? 0
    const max = item.max ?? 100
    const text = (value ?? '').trim()
    if (text === '') return item.optional || 'Wajib diisi'
    if (isLength ? !isDecimal(text) : !/^\d+$/.test(text)) {
        return isLength ? 'Angka tidak valid, contoh 4.5' : 'Isi angka bulat, contoh 2'
    }
    const n = Number(text)
    if (n < min) return `Minimal ${min}`
    if (n > max) return `Maksimal ${max}`
    return true
}
