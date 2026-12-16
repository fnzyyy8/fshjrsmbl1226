// Run: node --experimental-strip-types --test src/domains/ba-signatures/format.test.ts
// Same cases as BaPlaceholders::format / words on the server (aergas).
import assert from 'node:assert/strict';
import {test} from 'node:test';

import {formatBaValue, indonesianWords} from './format.ts';

test('dates without a format print as dd/mm/yyyy', () => {
    assert.equal(formatBaValue('2026-12-15', null), '15/12/2026');
    assert.equal(formatBaValue('2026-12-15 08:30:00', null), '15/12/2026');
});

test('date formats', () => {
    assert.equal(formatBaValue('2026-12-15', 'hari'), 'Selasa');
    assert.equal(formatBaValue('2026-12-15', 'tanggal'), 'Lima Belas');
    assert.equal(formatBaValue('2026-12-15', 'bulan'), 'Desember');
    assert.equal(formatBaValue('2026-12-15', 'tahun'), 'Dua Ribu Dua Puluh Enam');
});

test('a month and year (gas_in_data.awal_kalibrasi)', () => {
    assert.equal(formatBaValue('2026-12', null), 'Desember 2026');
    assert.equal(formatBaValue('2026-03', 'bulan'), 'Maret');
    assert.equal(formatBaValue('2026-03', 'tahun'), 'Dua Ribu Dua Puluh Enam');
});

test('text and empty values', () => {
    assert.equal(formatBaValue('', null), '');
    assert.equal(formatBaValue('', 'hari'), '');
    assert.equal(formatBaValue('Jl. Melati', null), 'Jl. Melati');
});

test('numbers in words', () => {
    assert.equal(indonesianWords(11), 'Sebelas');
    assert.equal(indonesianWords(19), 'Sembilan Belas');
    assert.equal(indonesianWords(21), 'Dua Puluh Satu');
    assert.equal(indonesianWords(110), 'Seratus Sepuluh');
    assert.equal(indonesianWords(1000), 'Seribu');
    assert.equal(indonesianWords(2026), 'Dua Ribu Dua Puluh Enam');
});
