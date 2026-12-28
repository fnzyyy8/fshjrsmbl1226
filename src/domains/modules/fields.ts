import {conversionKey, toApiMaterials} from "@/domains/material/conversion";
import {MATERIAL_MODULES, type MaterialGroup, type MaterialModule} from "@/domains/material/items";
import {type ExtraField, extraFromApi, extraToApi, INPUT_MODULES, type InputModule} from "@/domains/modules/config";
import type {ModuleDetail} from "@/domains/modules/types";

/** Header as the store / update endpoints validate it (date, notes, extras, materials). '' = empty. */
export type ModuleFields = Record<string, string>;

/**
 * The fields the earlier steps passed on in the route params (tanggal, notes, extras by column
 * name, materials as JSON), in the shape the store / update endpoints expect.
 */
export function moduleFieldsFromParams(
    module: InputModule,
    params: Record<string, string | string[] | undefined>,
): ModuleFields {
    const input = INPUT_MODULES[module];
    const text = (key: string) => {
        const value = params[key];
        return (Array.isArray(value) ? value[0] : value) ?? '';
    };

    // Every value as text: '' reaches Laravel as null (ConvertEmptyStringsToNull).
    const fields: ModuleFields = {
        reff_id_pelanggan: text('reff'),
        [input.dateField]: text('tanggal'),
        notes: text('notes'),
    };
    for (const field of input.extraFields as ExtraField[]) {
        fields[field.key] = extraToApi(field, text(field.key));
    }
    // SK / SR: sent only when picked, so an empty value never clears the saved source.
    if (input.isometric && text('isometric_source')) fields.isometric_source = text('isometric_source');
    // SK / SR: time of the pneumatic "start" photo, sent only when one was taken (never cleared).
    if (input.isometric && text('pneumatic_start_at')) fields.pneumatic_start_at = text('pneumatic_start_at');
    const materials = text('materials');
    Object.assign(fields, materials ? JSON.parse(materials) as ModuleFields : {});

    return fields;
}

/**
 * Every value of a module's form as text, flat: tanggal, notes, isometric_source,
 * pneumatic_start_at, the extra fields, the material counts and konversi__<kode>.
 */
export type FormValues = Record<string, string>;

/** Material rows of the module (none for Gas In), without the conversion appliances. */
function materialKeys(module: InputModule): string[] {
    if (!INPUT_MODULES[module].hasMaterial) return [];
    const groups: MaterialGroup[] = MATERIAL_MODULES[module as MaterialModule].groups;
    return groups.flatMap((group) => group.items.map((item) => item.key));
}

const text = (value: string | number | null | undefined) =>
    value === null || value === undefined ? '' : String(value);

/** A saved record as the form shows it. */
export function formValuesFromDetail(module: InputModule, detail: ModuleDetail): FormValues {
    const input = INPUT_MODULES[module];
    const values: FormValues = {tanggal: text(detail.tanggal), notes: text(detail.notes)};
    for (const field of input.extraFields as ExtraField[]) {
        values[field.key] = extraFromApi(field, detail.materials[field.key]);
    }
    if (input.isometric) {
        values.isometric_source = text(detail.isometric_source);
        values.pneumatic_start_at = text(detail.pneumatic_start_at);
    }
    for (const key of materialKeys(module)) values[key] = text(detail.materials[key]);
    if (module === 'sk') {
        for (const item of detail.conversion_items ?? []) values[conversionKey(item.kode)] = text(item.jumlah);
    }
    return values;
}

/** The form's values as the store / update endpoints expect them. */
export function fieldsFromFormValues(module: InputModule, reff: string, values: FormValues): ModuleFields {
    const keys = [...materialKeys(module), ...Object.keys(values).filter((key) => key.startsWith(conversionKey('')))];
    const materials = Object.fromEntries(keys.map((key) => [key, (values[key] ?? '').trim()]));
    return moduleFieldsFromParams(module, {...values, reff, materials: JSON.stringify(toApiMaterials(materials))});
}
