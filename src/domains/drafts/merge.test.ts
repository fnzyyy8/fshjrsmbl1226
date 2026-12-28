import assert from 'node:assert/strict';
import {test} from 'node:test';

import {fullSk, photo, withPhoto} from '@/domains/drafts/fixtures';
import {mergeDraft, resolveConflict, sameValue, snapshotOf} from '@/domains/drafts/merge';
import {type FormDraft, hasUnsent, type ServerSnapshot} from '@/domains/drafts/types';
import type {ModuleDetail} from '@/domains/modules/types';

const no = {signaturePending: false};
const {photos: _p, ...plain} = fullSk;
const noPhotos: FormDraft = {...plain, photos: {}};

const s = (tekanan: string, patch: Partial<ServerSnapshot> = {}): ServerSnapshot => ({
    values: {...fullSk.values, tekanan_uji: tekanan}, photos: {}, moduleStatus: 'draft', dataLock: null, ...patch,
});
const d = ({base, local}: {base?: string, local: string}): FormDraft => ({
    ...noPhotos, recordId: 7, values: {...fullSk.values, tekanan_uji: local}, ...(base ? {base: s(base)} : {}),
});
const pick = (r: ReturnType<typeof mergeDraft>) =>
    r.kind === 'ok' ? {kind: r.kind, needsPut: r.needsPut, tekanan_uji: r.values.tekanan_uji} : r;

test('numbers are compared as numbers, text as text', () => {
    assert.equal(sameValue('sk', 'tekanan_uji', '2,5', '2.50'), true);
    assert.equal(sameValue('sk', 'panjang_pipa_gl_medium_m', '6', '6.00'), true);
    assert.equal(sameValue('sk', 'konversi__kompor', '2', '2.0'), true);
    assert.equal(sameValue('sk', 'notes', '', undefined), true);
    assert.equal(sameValue('sk', 'notes', ' a ', 'a'), true);
    assert.equal(sameValue('sr', 'no_seri_mgrt', '00123', '123'), false);
    assert.equal(sameValue('sk', 'tekanan_uji', '', '0'), false);
});

test('a change made only on the phone is sent', () => {
    assert.deepEqual(pick(mergeDraft(d({base: '2.0', local: '2,5'}), s('2.0'), no)), {kind: 'ok', needsPut: true, tekanan_uji: '2,5'});
});

test('a change made only on the server is taken', () => {
    assert.deepEqual(pick(mergeDraft(d({base: '2.0', local: '2.0'}), s('3.0'), no)), {kind: 'ok', needsPut: false, tekanan_uji: '3.0'});
});

test('a server change is asked about once the customer signed', () => {
    assert.equal(mergeDraft(d({base: '2.0', local: '2.0'}), s('3.0'), {signaturePending: true}).kind, 'conflict');
});

test('two different changes are a conflict that names both values', () => {
    const r = mergeDraft(d({base: '2.0', local: '2,5'}), s('3.0'), no);
    assert.equal(r.kind, 'conflict');
    if (r.kind !== 'conflict') return;
    assert.deepEqual(r.conflicts, [{kind: 'value', key: 'tekanan_uji', label: 'Tekanan Uji (bar)', local: '2,5', server: '3.0'}]);
    assert.equal(r.serverOnly, false);
});

test('without a base a different value is a conflict, an empty one follows the server', () => {
    assert.equal(mergeDraft(d({local: '2,5'}), s('3.0'), no).kind, 'conflict');
    assert.deepEqual(pick(mergeDraft(d({local: ''}), s('3.0'), no)), {kind: 'ok', needsPut: false, tekanan_uji: '3.0'});
});

test('the same change on both sides needs nothing', () => {
    assert.deepEqual(pick(mergeDraft(d({base: '2.0', local: '3'}), s('3.0'), no)), {kind: 'ok', needsPut: false, tekanan_uji: '3'});
});

test('different data on a locked record can only follow the server', () => {
    const r = mergeDraft(d({base: '2.0', local: '2,5'}), s('2.0', {dataLock: 'Terkunci'}), no);
    assert.equal(r.kind === 'conflict' && r.serverOnly, true);
});

const valve = (url: string | null, status = 'draft') => ({photos: {valve: {url, status}}});
const withValve = (p: Parameters<typeof photo>[0]): FormDraft => ({
    ...withPhoto(d({base: '2,5', local: '2,5'}), 'valve', photo(p)), base: s('2,5', valve('old')),
});

test('a photo changed on both sides is a conflict', () => {
    const r = mergeDraft(withValve({revision: 2, uploadedRevision: 0}), s('2,5', valve('new')), no);
    assert.equal(r.kind === 'conflict' && r.conflicts[0].kind, 'photo');
    assert.equal(r.kind === 'conflict' && r.conflicts[0].label, 'Valve SK');
});

test('a photo whose upload answer was lost is ours and not sent again', () => {
    const r = mergeDraft(withValve({revision: 2, uploadedRevision: 0, sendingRevision: 2}), s('2,5', valve('new')), no);
    assert.equal(r.kind, 'ok');
    assert.deepEqual(r.kind === 'ok' && r.uploaded, ['valve']);
});

test('an interrupted first upload counts too, an unchanged server photo does not', () => {
    const first = {...withValve({revision: 2, sendingRevision: 2}), base: s('2,5')};
    const r = mergeDraft(first, s('2,5', valve('new')), no);
    assert.deepEqual(r.kind === 'ok' && r.uploaded, ['valve']);
    const same = mergeDraft(withValve({revision: 2, sendingRevision: 2}), s('2,5', valve('old')), no);
    assert.deepEqual(same.kind === 'ok' && same.uploaded, []);
});

test('a photo replaced while the earlier one was sent is no conflict and still goes out', () => {
    const r = mergeDraft(withValve({revision: 3, uploadedRevision: 0, sendingRevision: 2}), s('2,5', valve('new')), no);
    assert.deepEqual(r.kind === 'ok' && r.uploaded, []);
});

test('an uploaded phone photo makes room for a newer server photo', () => {
    const r = mergeDraft(withValve({revision: 2, uploadedRevision: 2}), s('2,5', valve('new')), no);
    assert.deepEqual(r.kind === 'ok' && r.dropPhotos, ['valve']);
});

test('an uploaded phone photo that was deleted on the server leaves the phone too', () => {
    const r = mergeDraft(withValve({revision: 2, uploadedRevision: 2}), s('2,5'), no);
    assert.deepEqual(r.kind === 'ok' && r.dropPhotos, ['valve']);
});

test('a photo file moved after the CGP approval is not a change', () => {
    const r = mergeDraft(withValve({revision: 2, uploadedRevision: 0}), s('2,5', valve('moved', 'cgp_approved')), no);
    assert.equal(r.kind, 'ok');
});

const inConflict = (): FormDraft => {
    const draft = withValve({revision: 2, uploadedRevision: 0});
    const server = s('3.0', valve('new'));
    const changed = {...draft, values: {...draft.values, tekanan_uji: '4', notes: 'baru'}};
    const r = mergeDraft(changed, server, no);
    assert.equal(r.kind, 'conflict');
    return {...changed, problem: {
        kind: 'conflict', message: 'x', conflicts: r.kind === 'conflict' ? r.conflicts : [], server,
    }};
};

test('choosing the phone keeps its values and sends them', () => {
    const draft = inConflict();
    const r = resolveConflict(draft, 'local');
    assert.equal(r.values.tekanan_uji, '4');
    assert.equal(r.photos.valve.revision, 2);
    assert.equal(r.problem, undefined);
    assert.equal(r.revision > draft.revision, true);
    assert.deepEqual(r.base, draft.problem?.server);
    assert.equal(mergeDraft(r, s('3.0', valve('new')), no).kind, 'ok');
});

test('choosing the server replaces only what differs', () => {
    const r = resolveConflict(inConflict(), 'server');
    assert.equal(r.values.tekanan_uji, '3.0');
    assert.equal(r.values.notes, 'baru');
    assert.equal(r.photos.valve, undefined);
    assert.equal(r.problem, undefined);
    assert.equal(hasUnsent(r), true);
});

test('answering a conflict does not undo another change made on the server', () => {
    const draft = d({base: '2.0', local: '2,5'});
    const server = s('3.0', {values: {...fullSk.values, tekanan_uji: '3.0', holding_time: '30'}});
    const asked: FormDraft = {...draft, problem: {
        kind: 'conflict', message: 'x', server,
        conflicts: [{kind: 'value', key: 'tekanan_uji', label: '', local: '2,5', server: '3.0'}],
    }};
    assert.equal(resolveConflict(asked, 'local').values.holding_time, '30');
    assert.equal(resolveConflict(asked, 'local').values.tekanan_uji, '2,5');
});

test('a snapshot holds the form values, photos, status and lock', () => {
    const snap = snapshotOf('gas-in', {
        tanggal: '2026-12-28', notes: null, materials: {suhu: 20}, module_status: 'draft', data_lock: 'L',
        photos: {foto_regulator: {url: 'u', status: 'draft', rejection_reason: null}},
    } as unknown as ModuleDetail);
    assert.equal(snap.values.suhu, '20');
    assert.equal(snap.moduleStatus, 'draft');
    assert.equal(snap.dataLock, 'L');
    assert.equal(snap.photos.foto_regulator.url, 'u');
});
