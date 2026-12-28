import assert from 'node:assert/strict';
import {test} from 'node:test';

import {fullSk} from '@/domains/drafts/fixtures';
import {moduleRecord, nextModule, phoneState, type RecordSources, viewOf, waitsInOldQueue} from '@/domains/work/record';

const canEdit = (status: string | null) => ['draft', 'rejected'].includes(status ?? 'draft');
const sources = (patch: Partial<RecordSources> = {}): RecordSources => ({
    name: 'SK', draft: undefined, lookup: {status: 'lanjut', moduleStatus: null}, record: null,
    detail: undefined, online: true, inOldQueue: false, canEdit, ...patch,
});
const saved = {id: 7, module_status: 'draft'};

test('nothing on the phone or the server: a new form', () => {
    assert.deepEqual(moduleRecord(sources()), {state: 'new', status: null});
});

test('a customer that is cancelled or not validated gets no new form', () => {
    assert.equal(moduleRecord(sources({lookup: {status: 'batal', moduleStatus: null}})).state, 'blocked');
    const pending = moduleRecord(sources({lookup: {status: 'pending', moduleStatus: null}}));
    assert.equal(pending.reason, 'Pelanggan belum divalidasi. Minta Admin / Super Admin memvalidasinya dulu.');
});

test('a saved record opens once its detail is there', () => {
    assert.equal(moduleRecord(sources({record: saved})).state, 'loading');
    assert.deepEqual(moduleRecord(sources({record: saved, detail: {status: 'draft'}})),
        {state: 'open', status: 'draft', recordId: 7});
    assert.equal(moduleRecord(sources({record: saved, detail: {status: 'cgp_review'}})).state, 'read-only');
    const failed = moduleRecord(sources({record: saved, detailError: 'Server sibuk'}));
    assert.deepEqual([failed.state, failed.reason], ['blocked', 'Server sibuk']);
});

test('online, the record decides, not an older lookup', () => {
    assert.equal(moduleRecord(sources({lookup: {status: 'lanjut', moduleStatus: 'draft'}})).state, 'new');
    assert.equal(moduleRecord(sources({record: undefined})).state, 'loading');
    // The record list could not be read: the lookup says there is none.
    assert.equal(moduleRecord(sources({record: undefined, recordError: 'Tidak boleh'})).state, 'new');
});

test('offline, data that is only on the server waits for a connection', () => {
    const offline = {online: false, record: undefined};
    assert.equal(moduleRecord(sources({...offline, lookup: {status: 'lanjut', moduleStatus: 'draft'}})).state, 'needs-online');
    assert.equal(moduleRecord(sources({...offline, record: null, lookup: {status: 'lanjut', moduleStatus: 'draft'}})).state, 'needs-online');
    assert.equal(moduleRecord(sources(offline)).state, 'new');
    // Read before the signal went: it stays open.
    assert.equal(moduleRecord(sources({online: false, record: saved, detail: {status: 'draft'}})).state, 'open');
});

test('a draft opens without anything else', () => {
    const draft = {...fullSk, recordId: undefined, base: undefined};
    assert.equal(moduleRecord(sources({draft, lookup: undefined, record: undefined, online: false})).state, 'open');
    assert.equal(moduleRecord(sources({draft, record: {id: 7, module_status: 'completed'}})).state, 'read-only');
});

test('without customer data there is nothing to open', () => {
    assert.equal(moduleRecord(sources({lookup: undefined})).state, 'loading');
    assert.deepEqual(moduleRecord(sources({lookup: undefined, lookupError: 'Tidak ditemukan'})),
        {state: 'blocked', status: null, reason: 'Tidak ditemukan'});
});

test('data of the older version still in the outbox keeps the form closed for changes', () => {
    assert.equal(moduleRecord(sources({inOldQueue: true})).state, 'read-only');
    const items = [{label: 'SK 00123456 – foto Valve SK'}, {label: 'TTD BA SR 00123456 – Budi'}];
    assert.equal(waitsInOldQueue(items, 'sk', '00123456'), true);
    assert.equal(waitsInOldQueue(items, 'sr', '00123456'), false);
    assert.equal(waitsInOldQueue(items, 'sk', '0012345'), false);
});

test('a saved record without a draft is judged by the same rules', () => {
    const seed = {recordId: 7, values: fullSk.values, base: {values: fullSk.values, photos: {}, moduleStatus: 'draft', dataLock: null}};
    const view = viewOf({userId: 1, reff: '00123456', module: 'sk'}, undefined, seed);
    assert.equal(view.revision, view.syncedRevision);
    assert.equal(view.values, seed.values);
    assert.equal(viewOf(fullSk, fullSk, seed), fullSk);
});

test('what the phone says about signing', () => {
    assert.equal(phoneState(fullSk), 'complete');
    assert.equal(phoneState({...fullSk, values: {}}), 'incomplete');
    assert.equal(phoneState({...fullSk, problem: {kind: 'validation', message: 'x'}}), 'incomplete');
    assert.equal(phoneState(undefined), 'server');
});

test('the next form follows the modules of the account', () => {
    assert.equal(nextModule(['sk', 'sr', 'gas-in'], 'sk'), 'sr');
    assert.equal(nextModule(['sk', 'gas-in'], 'sk'), 'gas-in');
    assert.equal(nextModule(['sk'], 'sk'), null);
});
