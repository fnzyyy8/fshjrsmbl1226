import assert from 'node:assert/strict';
import {test} from 'node:test';

import {blockedByDraft, dataLocked, needsUnlock, photoLocked, readyToSend, signaturePending} from '@/domains/drafts/dependents';
import {fullSk, without} from '@/domains/drafts/fixtures';
import {draftKey, type FormDraft} from '@/domains/drafts/types';

const key = draftKey(fullSk);
const waiting = [{dependsOn: key, status: 'pending' as const}];
const synced: FormDraft = {...fullSk, syncedRevision: 1};
const {valve: _valve, ...otherPhotos} = fullSk.photos;
const lost: FormDraft = {...fullSk, photos: otherPhotos, lostPhotos: ['Valve SK']};
const checked = new Set(['k']);

test('a signature waits for its draft only', () => {
    assert.equal(blockedByDraft({dependsOn: 'k'}, {k: fullSk}, checked), true);
    assert.equal(blockedByDraft({dependsOn: 'k'}, {k: synced}, checked), false);
    assert.equal(blockedByDraft({dependsOn: 'k'}, {}, checked), false);
    assert.equal(blockedByDraft({}, {k: fullSk}, checked), false);
});

test('a signature waits until the server data was compared, and while there is a question', () => {
    assert.equal(blockedByDraft({dependsOn: 'k'}, {k: synced}, new Set()), true);
    assert.equal(blockedByDraft({dependsOn: 'k'}, {k: {...synced, problem: {kind: 'conflict', message: 'x'}}}, checked), true);
});

test('a signature waits while a photo of its form is lost', () => {
    assert.equal(blockedByDraft({dependsOn: 'k'}, {k: {...lost, syncedRevision: 1}}, checked), true);
    // Another isometric source was chosen, or the photo was taken again: nothing is missing.
    assert.equal(blockedByDraft({dependsOn: 'k'}, {k: {...synced, lostPhotos: ['Valve SK']}}, checked), false);
});

test('a refused signature still counts as waiting on the phone', () => {
    assert.equal(signaturePending(waiting, key), true);
    assert.equal(signaturePending([{dependsOn: key, status: 'failed'}], key), true);
    assert.equal(signaturePending(waiting, '1:other:sk'), false);
    assert.equal(signaturePending([{status: 'pending'}], key), false);
});

test('data refused after the customer signed can be unlocked', () => {
    assert.equal(needsUnlock({...fullSk, problem: {kind: 'validation', message: 'x'}}, waiting), true);
    assert.equal(needsUnlock(lost, waiting), true);
    assert.equal(needsUnlock({...fullSk, problem: {kind: 'forbidden', message: 'x'}}, waiting), true);
    assert.equal(needsUnlock(fullSk, waiting), false);
    assert.equal(needsUnlock({...fullSk, problem: {kind: 'validation', message: 'x'}}, []), false);
});

test('every photo is locked after the customer signed, except a rejected one', () => {
    const signedNow = {signed: true, signatureWaiting: false, dataLock: null};
    assert.equal(photoLocked(signedNow, 'draft'), true);
    assert.equal(photoLocked(signedNow, 'cgp_approved'), true);
    assert.equal(photoLocked(signedNow, null), true);
    assert.equal(photoLocked(signedNow, 'tracer_rejected'), false);
    assert.equal(photoLocked(signedNow, 'cgp_rejected'), false);
    assert.equal(photoLocked({signed: false, signatureWaiting: true, dataLock: null}, null), true);
    assert.equal(photoLocked({signed: false, signatureWaiting: false, dataLock: 'x'}, null), true);
    assert.equal(photoLocked({signed: false, signatureWaiting: false, dataLock: null}, 'draft'), false);
    assert.equal(dataLocked(signedNow), true);
    assert.equal(dataLocked({signed: false, signatureWaiting: false, dataLock: null}), false);
});

test('only a complete change without a question is sent by itself', () => {
    const base = (moduleStatus: string) => ({values: {}, photos: {}, moduleStatus, dataLock: null});
    assert.equal(readyToSend(fullSk), true);
    assert.equal(readyToSend(synced), false);
    assert.equal(readyToSend(without(fullSk, 'holding_time')), false);
    assert.equal(readyToSend({...fullSk, problem: {kind: 'conflict', message: 'x'}}), false);
    assert.equal(readyToSend({...fullSk, base: base('draft')}), true);
    assert.equal(readyToSend({...fullSk, base: base('rejected')}), false);
});
