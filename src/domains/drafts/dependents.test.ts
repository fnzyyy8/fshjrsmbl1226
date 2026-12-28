import assert from 'node:assert/strict';
import {test} from 'node:test';

import {blockedByDraft, dataLocked, needsUnlock, photoLocked, readyToSend, signaturePending} from '@/domains/drafts/dependents';
import {fullSk, without} from '@/domains/drafts/fixtures';
import {draftKey, type FormDraft} from '@/domains/drafts/types';

const key = draftKey(fullSk);
const waiting = [{dependsOn: key, status: 'pending' as const}];
const synced: FormDraft = {...fullSk, syncedRevision: 1};

test('a signature waits for its draft only', () => {
    assert.equal(blockedByDraft({dependsOn: 'k'}, {k: fullSk}), true);
    assert.equal(blockedByDraft({dependsOn: 'k'}, {k: synced}), false);
    assert.equal(blockedByDraft({dependsOn: 'k'}, {}), false);
    assert.equal(blockedByDraft({}, {k: fullSk}), false);
});

test('a refused signature still counts as waiting on the phone', () => {
    assert.equal(signaturePending(waiting, key), true);
    assert.equal(signaturePending([{dependsOn: key, status: 'failed'}], key), true);
    assert.equal(signaturePending(waiting, '1:other:sk'), false);
    assert.equal(signaturePending([{status: 'pending'}], key), false);
});

test('data refused after the customer signed can be unlocked', () => {
    assert.equal(needsUnlock({...fullSk, problem: {kind: 'validation', message: 'x'}}, waiting), true);
    assert.equal(needsUnlock({...fullSk, lostPhotos: ['Valve SK']}, waiting), true);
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
