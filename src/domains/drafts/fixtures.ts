import type {DraftPhoto, FormDraft} from '@/domains/drafts/types';

/** Drafts for the unit tests only. */

export function photo(patch: Partial<DraftPhoto> = {}): DraftPhoto {
    return {file: 'photo.jpg', revision: 1, uploadedRevision: 0, ...patch};
}

export const fullSk: FormDraft = {
    version: 1, userId: 1, reff: '00123456', module: 'sk', lastStep: 'data',
    values: {
        tanggal: '2026-12-28', notes: '', tekanan_uji: '2,5', holding_time: '15', isometric_source: 'gambar',
        panjang_pipa_gl_medium_m: '6.5', qty_elbow_1_2_galvanis: '2', qty_tee_1_2: '1', qty_sockdraft_galvanis_1_2: '1',
        qty_double_nipple_1_2: '1', qty_ball_valve_1_2: '1', qty_nipel_selang_1_2: '1', qty_elbow_reduce_3_4_1_2: '1',
        qty_long_elbow_3_4_male_female: '1', qty_klem_pipa_1_2: '4', qty_seal_tape: '1',
    },
    photos: {pneumatic_start: photo(), pneumatic_finish: photo(), valve: photo(), isometrik_scan: photo()},
    revision: 1, syncedRevision: 0, savedAt: '2026-12-28T03:42:00.000Z',
};

export function without(d: FormDraft, ...keys: string[]): FormDraft {
    return {...d, values: Object.fromEntries(Object.entries(d.values).filter(([key]) => !keys.includes(key)))};
}

export function withPhoto(d: FormDraft, slot: string, value: DraftPhoto): FormDraft {
    return {...d, photos: {...d.photos, [slot]: value}};
}

export function withSource(d: FormDraft, source: string): FormDraft {
    return {...d, values: {...d.values, isometric_source: source}};
}
