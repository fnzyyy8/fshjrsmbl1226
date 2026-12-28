import assert from 'node:assert/strict';
import {test} from 'node:test';

import {fullSk} from '@/domains/drafts/fixtures';
import type {DraftStorage} from '@/domains/drafts/storage';
import {createDraftStore} from '@/domains/drafts/store';
import {draftKey, type FormDraft, hasUnsent} from '@/domains/drafts/types';

const ref = {userId: 1, reff: '00123456', module: 'sk' as const};
const key = draftKey(ref);

function setup(saved: FormDraft[] = []) {
    const log: string[] = [];
    const written: FormDraft[] = [];
    const gate: { wait: Promise<void> | null, fail: boolean } = {wait: null, fail: false};
    const storage: DraftStorage = {
        loadAll: async (userId) => ({drafts: saved.filter((d) => d.userId === userId), broken: []}),
        async save(d) {
            if (gate.wait) await gate.wait;
            if (gate.fail) throw new Error('penuh');
            written.push(d);
            log.push(`save:${d.revision}`);
        },
        addPhoto: async (_ref, slot, revision) => `1/x/${slot}-${revision}.jpg`,
        remove: async () => {
            log.push('remove');
        },
        photoUri: (p) => p,
        photoExists: () => true,
    };
    const store = createDraftStore(storage);
    return {store, log, written, gate, draft: () => store.getState().drafts[key]};
}

test('loading shows only the drafts of the account', async () => {
    const {store} = setup([fullSk, {...fullSk, userId: 2}]);
    await store.getState().load(1);
    assert.deepEqual(Object.keys(store.getState().drafts), [key]);
    assert.equal(store.getState().userId, 1);
    await store.getState().load(3);
    assert.deepEqual(store.getState().drafts, {});
});

test('opening a form writes nothing', async () => {
    const {store, log} = setup();
    await store.getState().setStep(ref, 'photos');
    await store.getState().patchValues(ref, {tanggal: '2026-12-28'}, {values: {tanggal: '2026-12-28'}});
    assert.deepEqual(store.getState().drafts, {});
    assert.deepEqual(log, []);
});

test('the first change also keeps the default date', async () => {
    const {store, draft} = setup();
    await store.getState().patchValues(ref, {notes: 'a'}, {values: {tanggal: '2026-12-28'}});
    assert.deepEqual(draft().values, {tanggal: '2026-12-28', notes: 'a'});
    assert.equal(draft().revision, 1);
    assert.equal(hasUnsent(draft()), true);
});

test('a draft of a server record starts from its values, ID and base', async () => {
    const {store, draft} = setup();
    const base = {values: {notes: 'x'}, photos: {}, moduleStatus: 'draft', dataLock: null};
    await store.getState().patchValues(ref, {notes: 'y'}, {values: {notes: 'x'}, recordId: 7, base});
    assert.equal(draft().recordId, 7);
    assert.deepEqual(draft().base, base);
});

test('an unchanged value is not a new revision', async () => {
    const {store, draft} = setup();
    await store.getState().patchValues(ref, {notes: 'a'});
    await store.getState().patchValues(ref, {notes: 'a', suhu: ''});
    assert.equal(draft().revision, 1);
});

test('saved is shown only after the file is written', async () => {
    const {store, gate} = setup();
    let open = () => {};
    gate.wait = new Promise((resolve) => {
        open = resolve;
    });
    const saving = store.getState().patchValues(ref, {notes: 'a'});
    assert.equal(store.getState().saveState[key], 'saving');
    open();
    await saving;
    assert.equal(store.getState().saveState[key], 'saved');
});

test('a failed write shows failed and keeps the text', async () => {
    const {store, gate, draft, written} = setup();
    gate.fail = true;
    await store.getState().patchValues(ref, {notes: 'a'});
    assert.equal(store.getState().saveState[key], 'failed');
    assert.equal(draft().values.notes, 'a');
    gate.fail = false;
    await store.getState().retrySave(key);
    assert.equal(store.getState().saveState[key], 'saved');
    assert.equal(written.at(-1)?.values.notes, 'a');
});

test('an earlier write that ends late does not hide a newer unsaved change', async () => {
    const {store, gate} = setup();
    let open = () => {};
    gate.wait = new Promise((resolve) => {
        open = resolve;
    });
    const first = store.getState().patchValues(ref, {notes: 'a'});
    let open2 = () => {};
    gate.wait = new Promise((resolve) => {
        open2 = resolve;
    });
    const second = store.getState().patchValues(ref, {notes: 'b'});
    open();
    await first;
    assert.equal(store.getState().saveState[key], 'saving');
    open2();
    await second;
    assert.equal(store.getState().saveState[key], 'saved');
});

test('editing a refused field clears the validation problem, not a conflict', async () => {
    const {store, draft} = setup();
    await store.getState().patchValues(ref, {notes: 'a'});
    await store.getState().update(key, (d) => ({...d, problem: {kind: 'validation', message: 'x', fields: {notes: ['x']}}}));
    await store.getState().patchValues(ref, {notes: 'b'});
    assert.equal(draft().problem, undefined);
    await store.getState().update(key, (d) => ({...d, problem: {kind: 'conflict', message: 'x'}}));
    await store.getState().patchValues(ref, {notes: 'c'});
    assert.equal(draft().problem?.kind, 'conflict');
});

test('a new photo is a new revision and fills a lost slot', async () => {
    const {store, draft} = setup();
    await store.getState().patchValues(ref, {notes: 'a'});
    await store.getState().update(key, (d) => ({...d, lostPhotos: ['Valve SK', 'Pneumatic SK Start']}));
    await store.getState().putPhoto(ref, 'valve', {uri: 'a.jpg', takenAt: 't'});
    assert.deepEqual(draft().photos.valve, {file: '1/x/valve-2.jpg', takenAt: 't', revision: 2, uploadedRevision: 0});
    assert.equal(draft().revision, 2);
    assert.deepEqual(draft().lostPhotos, ['Pneumatic SK Start']);
    await store.getState().clearPhoto(ref, 'valve');
    assert.equal(draft().photos.valve, undefined);
});

test('a photo can be the first change of a form', async () => {
    const {store, draft} = setup();
    await store.getState().putPhoto(ref, 'valve', {uri: 'a.jpg'}, {values: {tanggal: '2026-12-28'}});
    assert.equal(draft().values.tanggal, '2026-12-28');
    assert.equal(draft().photos.valve.revision, 1);
});

test('the open step is kept without counting as a change', async () => {
    const {store, draft} = setup();
    await store.getState().patchValues(ref, {notes: 'a'});
    await store.getState().setStep(ref, 'photos');
    assert.equal(draft().lastStep, 'photos');
    assert.equal(draft().revision, 1);
});

test('a removed draft is gone from the phone and an update after it does nothing', async () => {
    const {store, log, draft} = setup();
    await store.getState().patchValues(ref, {notes: 'a'});
    await store.getState().remove(key);
    await store.getState().update(key, (d) => ({...d, recordId: 3}));
    assert.equal(draft(), undefined);
    assert.deepEqual(log, ['save:1', 'remove']);
});
