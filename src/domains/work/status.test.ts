import assert from 'node:assert/strict';
import {test} from 'node:test';

import {fullSk, photo, without} from '@/domains/drafts/fixtures';
import type {FormDraft} from '@/domains/drafts/types';
import {saveLine, signTabText, tabStatus} from '@/domains/work/status';

// 10:47 on the phone's own clock, whatever the time zone of the test machine.
const at = (h: number, m: number) => new Date(2026, 11, 28, h, m).toISOString();
const draft: FormDraft = {...fullSk, savedAt: at(10, 42)};
const sent: FormDraft = {
    ...draft, syncedRevision: 1, syncedAt: at(10, 47), recordId: 7,
    photos: Object.fromEntries(Object.keys(fullSk.photos).map((slot) => [slot, photo({uploadedRevision: 1})])),
};
const partial = without(draft, 'holding_time', 'qty_seal_tape');
const line = (d: FormDraft | undefined, patch: Partial<Parameters<typeof saveLine>[0]> = {}) =>
    saveLine({draft: d, saveState: 'saved', online: true, signaturesWaiting: 0, ...patch});

test('tab status', () => {
    assert.equal(tabStatus({draft: undefined, serverStatus: null, online: true}), 'Belum diisi');
    assert.equal(tabStatus({draft, serverStatus: null, online: false}), 'Tunggu sinyal');
    assert.equal(tabStatus({draft, serverStatus: null, online: true}), 'Lengkap');
    assert.equal(tabStatus({draft: partial, serverStatus: null, online: false}), 'Draft');
    assert.equal(tabStatus({draft: undefined, serverStatus: 'draft', online: true}), 'Draft');
    assert.equal(tabStatus({draft: sent, serverStatus: 'draft', online: true}), 'Lengkap');
    assert.equal(tabStatus({draft, serverStatus: 'rejected', online: false}), 'Ditolak');
    assert.equal(tabStatus({draft: undefined, serverStatus: 'cgp_review', online: true}), 'Terkirim');
    assert.equal(tabStatus({draft: undefined, serverStatus: 'completed', online: null}), 'Terkirim');
});

test('without an answer from the server the draft\'s own copy of the status counts', () => {
    const base = {values: {}, photos: {}, moduleStatus: 'rejected', dataLock: null};
    assert.equal(tabStatus({draft: {...draft, base}, serverStatus: undefined, online: false}), 'Ditolak');
});

test('save line', () => {
    assert.equal(line(undefined), '');
    assert.equal(line(draft), 'Tersimpan di HP 10:42');
    assert.equal(line(sent), 'Tersimpan di HP dan server 10:47');
    assert.equal(line(draft, {online: false}), 'Tersimpan di HP · menunggu sinyal');
    assert.equal(line(partial), 'Tersimpan di HP · 2 isian wajib belum diisi');
    assert.equal(line(partial, {online: false}), 'Tersimpan di HP · 2 isian wajib belum diisi');
    assert.equal(line(draft, {saveState: 'saving'}), 'Menyimpan...');
    assert.equal(line(draft, {saveState: 'failed'}), 'Gagal menyimpan di HP');
});

test('missing photos are not counted as fields', () => {
    assert.equal(line({...draft, photos: {}}), 'Tersimpan di HP 10:42');
});

test('a signature on the phone waits for the signal', () => {
    assert.equal(line(sent, {signaturesWaiting: 1, online: false}), 'Tersimpan di HP · menunggu sinyal');
});

test('changes to sent or refused data wait for the button', () => {
    const base = (moduleStatus: string) => ({values: {}, photos: {}, moduleStatus, dataLock: null});
    for (const status of ['tracer_review', 'rejected']) {
        assert.equal(line({...draft, recordId: 7, base: base(status)}), 'Perubahan tersimpan di HP · belum dikirim');
    }
});

test('a problem is never shown as waiting', () => {
    assert.equal(line({...draft, problem: {kind: 'conflict', message: 'x'}}, {online: false}), 'Tersimpan di HP · perlu diperiksa');
});

test('sign tab', () => {
    assert.equal(signTabText({ready: 0, done: 0, total: 4}), 'Di akhir');
    assert.equal(signTabText({ready: 3, done: 0, total: 4}), '3 siap');
    assert.equal(signTabText({ready: 1, done: 3, total: 4}), '3 dari 4');
    assert.equal(signTabText({ready: 4, done: 0, total: 4}), '0 dari 4');
    assert.equal(signTabText({ready: 0, done: 0, total: 0}), 'Di akhir');
});
