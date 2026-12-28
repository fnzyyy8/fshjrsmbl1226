import assert from 'node:assert/strict';
import {test} from 'node:test';

import {draftBaValues, groupDocuments, nextDocument} from '@/domains/ba-signatures/run';
import type {BaStatus} from '@/domains/ba-signatures/types';
import {fullSk} from '@/domains/drafts/fixtures';

const ba = (ba_type: string, module: string, patch: Partial<BaStatus> = {}) => ({
    ba_type, module, short_label: ba_type, signed: false, can_preview_and_sign: false, ...patch,
}) as BaStatus;
const ISO = [ba('iso_sk', 'sk'), ba('iso_sr', 'sr')];
const shuffled = [ba('ba_gas_in', 'gas_in'), ...ISO, ba('ba_sr', 'sr'), ba('ba_mgrt', 'sr'), ba('ba_sk', 'sk')];

type Args = Parameters<typeof groupDocuments>[0];
const group = (patch: Partial<Args> = {}) => groupDocuments({
    statuses: shuffled, phone: {sk: 'complete', sr: 'complete', gas_in: 'incomplete'},
    queued: new Set(), missingPhotos: new Set(), online: true, ...patch,
});
const types = (list: BaStatus[]) => list.map((s) => s.ba_type);
const SERVER = {sk: 'server', sr: 'server', gas_in: 'server'} as const;

test('SK and SR are ready while Gas In is empty', () => {
    const g = group();
    assert.deepEqual(types(g.ready), ['ba_sk', 'ba_sr', 'ba_mgrt']);
    assert.deepEqual(types(g.later), ['ba_gas_in']);
    assert.equal(g.total, 4);
});

test('a signature waiting on the phone counts as done', () => {
    const g = group({queued: new Set(['ba_sk'])});
    assert.deepEqual(types(g.done), ['ba_sk']);
    assert.deepEqual(types(g.ready), ['ba_sr', 'ba_mgrt']);
});

test('an incomplete phone draft holds its document back even when the server allows it', () => {
    const statuses = [ba('ba_sk', 'sk', {can_preview_and_sign: true})];
    assert.deepEqual(types(group({statuses, phone: {...SERVER, sk: 'incomplete'}}).later), ['ba_sk']);
    assert.deepEqual(types(group({statuses, phone: SERVER}).ready), ['ba_sk']);
});

test('without a draft the server decides', () => {
    assert.deepEqual(types(group({phone: SERVER}).ready), []);
});

test('an isometric document counts only when it can be signed or is signed', () => {
    assert.equal(group().total, 4);
    const statuses = [ba('ba_sk', 'sk'), ba('iso_sk', 'sk', {can_preview_and_sign: true}), ba('iso_sr', 'sr', {signed: true})];
    const g = group({statuses});
    assert.equal(g.total, 3);
    assert.deepEqual(types(g.ready), ['ba_sk', 'iso_sk']);
    assert.deepEqual(types(g.done), ['iso_sr']);
});

test('a record without its isometric sheet is not ready', () => {
    const statuses = [ba('ba_sk', 'sk', {can_preview_and_sign: true})];
    assert.deepEqual(types(group({statuses, phone: SERVER, missingPhotos: new Set(['sk'])}).later), ['ba_sk']);
});

test('an isometric document cannot be signed without signal', () => {
    const statuses = [ba('iso_sk', 'sk', {can_preview_and_sign: true})];
    assert.deepEqual(types(group({statuses, online: false}).later), ['iso_sk']);
});

test('the run goes one document at a time', () => {
    assert.equal(nextDocument(['ba_sk', 'ba_sr', 'ba_mgrt'], 'ba_sk'), 'ba_sr');
    assert.equal(nextDocument(['ba_sk', 'ba_sr', 'ba_mgrt'], 'ba_mgrt'), null);
    assert.equal(nextDocument([], 'ba_sk'), null);
});

test('the preview prints what is in the draft', () => {
    const values = draftBaValues([fullSk, {...fullSk, reff: 'LAIN', values: {tanggal: '2020-01-01'}}], '00123456');
    assert.equal(values['sk_data.tanggal_instalasi'], '2026-12-28');
    assert.equal(values['sk_data.tekanan_uji'], '2.5');
    assert.deepEqual(draftBaValues([], '00123456'), {});
});
