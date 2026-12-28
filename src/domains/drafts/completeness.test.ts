import assert from 'node:assert/strict';
import {test} from 'node:test';

import {canSend, filledSlots, isComplete, missingOf} from '@/domains/drafts/completeness';
import {fullSk, photo, without, withPhoto, withSource} from '@/domains/drafts/fixtures';

test('a full SK is complete', () => {
    assert.deepEqual(missingOf('sk', fullSk), []);
    assert.equal(isComplete('sk', fullSk), true);
});

test('missing fields are listed in screen order with their step', () => {
    assert.deepEqual(missingOf('sk', without(fullSk, 'holding_time', 'panjang_pipa_gl_medium_m')).map((m) => [m.key, m.step]),
        [['holding_time', 'data'], ['panjang_pipa_gl_medium_m', 'material']]);
});

test('an optional material may stay empty', () => {
    assert.equal(isComplete('sk', without(fullSk, 'qty_tee_1_2')), true);
});

test('the data goes out before the photos, but not without the isometric source', () => {
    assert.equal(canSend('sk', {...fullSk, photos: {}}), true);
    assert.equal(isComplete('sk', {...fullSk, photos: {}}), false);
    assert.equal(canSend('sk', without(fullSk, 'isometric_source')), false);
});

test('Gas In needs its three photos and has no material', () => {
    assert.deepEqual(missingOf('gas-in', {values: {tanggal: '2026-12-28'}, photos: {}}).map((m) => m.key),
        ['foto_bubble_test', 'foto_regulator', 'foto_kompor_menyala']);
});

test('a drawing made on the web needs no isometric photo', () => {
    const {isometrik_scan: _, ...photos} = fullSk.photos;
    assert.equal(isComplete('sk', withSource({...fullSk, photos}, 'aplikasi')), true);
});

test('an invalid value counts as missing, also in an optional field or appliance', () => {
    const bad = {...fullSk, values: {...fullSk.values, qty_tee_1_2: '1.5', konversi__kompor: 'x', tekanan_uji: 'abc'}};
    assert.deepEqual(missingOf('sk', bad).map((m) => m.key), ['tekanan_uji', 'qty_tee_1_2', 'konversi__kompor']);
});

const server = (status: string, source = 'gambar') => ({
    values: {isometric_source: source}, moduleStatus: 'draft', dataLock: null,
    photos: {valve: {url: 'v', status}, isometrik_scan: {url: 'i', status}},
});

test('a photo on the server fills its slot unless it was rejected', () => {
    const none = {...fullSk, photos: {}};
    assert.equal(filledSlots('sk', {...none, base: server('draft')}).has('valve'), true);
    assert.equal(filledSlots('sk', {...none, base: server('tracer_rejected')}).has('valve'), false);
    assert.equal(filledSlots('sk', {...none, base: server('cgp_rejected')}).has('valve'), false);
});

test('the phone copy of a rejected photo does not fill the slot, a new photo does', () => {
    const base = server('tracer_rejected');
    assert.equal(filledSlots('sk', {...withPhoto(fullSk, 'valve', photo({revision: 3, uploadedRevision: 3})), base}).has('valve'), false);
    assert.equal(filledSlots('sk', {...withPhoto(fullSk, 'valve', photo({revision: 5, uploadedRevision: 3})), base}).has('valve'), true);
});

test('a picture does not fill the slot once the source is a PDF scan', () => {
    assert.equal(filledSlots('sk', withSource(fullSk, 'scan')).has('isometrik_scan'), false);
    const pdf = withPhoto(fullSk, 'isometrik_scan', photo({pdfName: 'iso.pdf'}));
    assert.equal(filledSlots('sk', withSource(pdf, 'scan')).has('isometrik_scan'), true);
    assert.equal(filledSlots('sk', withSource(pdf, 'gambar')).has('isometrik_scan'), false);
});

test('the sheet on the server does not fill the slot of another source', () => {
    const none = {...fullSk, photos: {}, base: server('draft', 'gambar')};
    assert.equal(filledSlots('sk', none).has('isometrik_scan'), true);
    assert.equal(filledSlots('sk', withSource(none, 'scan')).has('isometrik_scan'), false);
});
