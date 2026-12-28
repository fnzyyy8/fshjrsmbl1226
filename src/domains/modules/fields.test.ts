import assert from 'node:assert/strict';
import {test} from 'node:test';

import {fieldsFromFormValues, formValuesFromDetail} from '@/domains/modules/fields';
import type {ModuleDetail} from '@/domains/modules/types';

const detail: ModuleDetail = {
    id: 7, reff_id_pelanggan: 'X', nama_pelanggan: 'Budi', tanggal: '2026-12-28', notes: null, status: null,
    module_status: 'draft', materials: {}, isometric_source: null, photos: {},
} as unknown as ModuleDetail;

test('fields match what the create flow sends today', () => {
    const f = fieldsFromFormValues('sk', '00123456', {
        tanggal: '2026-12-28', tekanan_uji: '2,5', holding_time: '15', isometric_source: 'gambar',
        qty_ball_valve_1_2: '1', konversi__kompor: '2',
    });
    assert.equal(f.reff_id_pelanggan, '00123456');
    assert.equal(f.tanggal_instalasi, '2026-12-28');
    assert.equal(f.tekanan_uji, '2.5');
    assert.equal(f.holding_time, '15');
    assert.equal(f.isometric_source, 'gambar');
    assert.equal(f.qty_ball_valve_1_2, '1');
    assert.equal(f['konversi[kompor]'], '2');
    assert.equal(f.notes, '');
    assert.ok(!('pneumatic_start_at' in f));
});

test('a saved record goes to the form and back unchanged', () => {
    const v = formValuesFromDetail('gas-in', {...detail, materials: {awal_kalibrasi: '2026-12', suhu: null}});
    assert.equal(v.tanggal, '2026-12-28');
    assert.equal(v.awal_kalibrasi, '12/2026');
    assert.equal(v.suhu, '');
    assert.equal(fieldsFromFormValues('gas-in', 'X', v).awal_kalibrasi, '2026-12');
});

test('saved counts and conversions reach the form', () => {
    const v = formValuesFromDetail('sk', {
        ...detail, materials: {panjang_pipa_gl_medium_m: '6.50', qty_ball_valve_1_2: 1, tekanan_uji: 2.5},
        isometric_source: 'scan', pneumatic_start_at: '2026-12-28 10:00:00',
        conversion_items: [{kode: 'kompor', nama: 'Kompor', satuan: 'unit', jumlah: 2}, {kode: 'wh', nama: 'WH', satuan: 'unit', jumlah: null}],
    } as unknown as ModuleDetail);
    assert.equal(v.panjang_pipa_gl_medium_m, '6.50');
    assert.equal(v.qty_ball_valve_1_2, '1');
    assert.equal(v.tekanan_uji, '2.5');
    assert.equal(v.isometric_source, 'scan');
    assert.equal(v.pneumatic_start_at, '2026-12-28 10:00:00');
    assert.equal(v.konversi__kompor, '2');
    assert.equal(v.konversi__wh, '');
});
