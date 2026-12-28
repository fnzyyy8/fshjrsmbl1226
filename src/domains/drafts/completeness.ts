import type {DraftStep, FormDraft} from '@/domains/drafts/types';
import {conversionKey} from '@/domains/material/conversion';
import {MATERIAL_MODULES, type MaterialGroup, type MaterialModule} from '@/domains/material/items';
import {checkMaterial} from '@/domains/material/rules';
import {type ExtraField, extraFieldRules, INPUT_MODULES, type InputModule} from '@/domains/modules/config';
import {ISOMETRIC_SLOT, photoSlotsFor} from '@/domains/modules/isometric';

/*
 * What a draft still needs. The same rules as the form, so "Lengkap" and the automatic sending
 * never disagree with what the worker sees.
 */

type Content = Pick<FormDraft, 'values' | 'photos' | 'base'>;

export type Missing = { key: string, label: string, step: DraftStep, message: string };

/** Rejected by the tracer or CGP: the photo must be replaced, so it does not fill its slot. */
export function isRejectedPhoto(status: string | null | undefined): boolean {
    return status === 'tracer_rejected' || status === 'cgp_rejected';
}

/** Photo slots that have a usable file, on the phone or on the server. */
export function filledSlots(module: InputModule, d: Content): Set<string> {
    const source = d.values.isometric_source;
    const savedSource = d.base?.values.isometric_source;
    const filled = new Set<string>();

    for (const slot of photoSlotsFor(module, source)) {
        const onServer = d.base?.photos[slot.key];
        const rejected = isRejectedPhoto(onServer?.status);
        const own = d.photos[slot.key];
        // The sheet must be what the chosen source asks for: an image, or a PDF.
        const wantsPdf = slot.key === ISOMETRIC_SLOT && source ? source === 'scan' : null;

        if (own && (wantsPdf === null || wantsPdf === !!own.pdfName)
            // Uploaded and refused afterwards: the phone copy is the refused photo.
            && !(rejected && own.uploadedRevision >= own.revision)) {
            filled.add(slot.key);
        } else if (!own && onServer && !rejected && (wantsPdf === null || !savedSource || savedSource === source)) {
            filled.add(slot.key);
        }
    }
    return filled;
}

/** Everything still missing or invalid, in screen order. */
export function missingOf(module: InputModule, d: Content): Missing[] {
    const input = INPUT_MODULES[module];
    const missing: Missing[] = [];

    if (!d.values.tanggal) {
        missing.push({key: 'tanggal', label: input.dateLabel, step: 'data', message: `${input.dateLabel} wajib diisi`});
    }
    if (input.isometric && !d.values.isometric_source) {
        missing.push({
            key: 'isometric_source', label: 'Sumber Isometrik', step: 'data', message: 'Sumber isometrik wajib dipilih',
        });
    }
    for (const field of input.extraFields as ExtraField[]) {
        const value = (d.values[field.key] ?? '').trim();
        const rules = extraFieldRules(field);
        const answer = !value && rules.required ? rules.required : rules.validate(value);
        if (answer !== true) missing.push({key: field.key, label: field.label, step: 'data', message: answer});
    }

    if (input.hasMaterial) {
        const groups: MaterialGroup[] = MATERIAL_MODULES[module as MaterialModule].groups;
        for (const item of groups.flatMap((group) => group.items)) {
            const answer = checkMaterial(item, d.values[item.key]);
            if (answer !== true) missing.push({key: item.key, label: item.label, step: 'material', message: answer});
        }
    }
    // Conversion appliances are never required; a wrong count is still reported.
    for (const key of Object.keys(d.values).filter((k) => k.startsWith(conversionKey('')))) {
        const label = key.slice(conversionKey('').length);
        const answer = checkMaterial({key, label, unit: 'pcs', optional: true}, d.values[key]);
        if (answer !== true) missing.push({key, label, step: 'material', message: answer});
    }

    const filled = filledSlots(module, d);
    for (const slot of photoSlotsFor(module, d.values.isometric_source)) {
        if (!filled.has(slot.key)) {
            missing.push({key: slot.key, label: slot.label, step: 'photos', message: `Foto ${slot.label} belum ada`});
        }
    }
    return missing;
}

/** Data and materials are complete: the record may go to the server, its photos follow. */
export function canSend(module: InputModule, d: Content): boolean {
    return missingOf(module, d).every((m) => m.step === 'photos');
}

export function isComplete(module: InputModule, d: Content): boolean {
    return missingOf(module, d).length === 0;
}
