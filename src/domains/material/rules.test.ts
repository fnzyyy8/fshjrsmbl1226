import assert from 'node:assert/strict';
import {test} from 'node:test';

import type {MaterialItem} from '@/domains/material/items';
import {checkMaterial} from '@/domains/material/rules';

const pcs: MaterialItem = {key: 'a', label: 'A', unit: 'pcs'};
const meter: MaterialItem = {key: 'b', label: 'B', unit: 'm', max: 1000};

test('an empty amount is refused unless it is optional', () => {
    assert.equal(checkMaterial(pcs, ''), 'Wajib diisi');
    assert.equal(checkMaterial(pcs, undefined), 'Wajib diisi');
    assert.equal(checkMaterial({...pcs, optional: true}, ''), true);
});

test('zero counts as filled in', () => {
    assert.equal(checkMaterial(pcs, '0'), true);
});

test('pieces are whole numbers, lengths may have decimals', () => {
    assert.equal(checkMaterial(pcs, '1.5'), 'Isi angka bulat, contoh 2');
    assert.equal(checkMaterial(meter, '6.5'), true);
    assert.equal(checkMaterial(meter, '6.'), 'Angka tidak valid, contoh 4.5');
});

test('the server maximum is kept', () => {
    assert.equal(checkMaterial(pcs, '101'), 'Maksimal 100');
    assert.equal(checkMaterial(meter, '1000'), true);
});
