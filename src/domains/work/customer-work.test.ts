import assert from 'node:assert/strict';
import {test} from 'node:test';

import type {CustomerListItem} from '@/domains/customers/types';
import {fullSk} from '@/domains/drafts/fixtures';
import {lastDraft, moduleChips, waitingForGasIn} from '@/domains/work/customer-work';

const customer = (patch: Partial<CustomerListItem>): CustomerListItem => ({
    reff_id_pelanggan: '00123456', nama_pelanggan: 'Uji', alamat: null, padukuhan: null, kelurahan: null,
    status: 'lanjut', progress_status: null, sk_data: null, sr_data: null, gas_in_data: null, ...patch,
});
const record = (module_status: string) => ({id: 1, module_status});
const skSrSent = customer({sk_data: record('tracer_review'), sr_data: record('completed')});
const srStillDraft = customer({sk_data: record('tracer_review'), sr_data: record('draft')});

test('a customer waits for Gas In once SK and SR are sent', () => {
    assert.equal(waitingForGasIn([srStillDraft, skSrSent], ['gas_in'])?.reff_id_pelanggan, '00123456');
    assert.equal(waitingForGasIn([skSrSent], ['sk']), null);
    assert.equal(waitingForGasIn([srStillDraft], ['gas_in']), null);
    assert.equal(waitingForGasIn([{...skSrSent, gas_in_data: record('draft')}], ['gas_in']), null);
    assert.equal(waitingForGasIn([{...skSrSent, status: 'batal'}], ['gas_in']), null);
});

test('the newest draft of this account is the work to continue', () => {
    const older = {...fullSk, savedAt: '2026-12-27T03:00:00.000Z'};
    const newer = {...fullSk, module: 'sr' as const, savedAt: '2026-12-28T03:00:00.000Z'};
    const otherAccount = {...fullSk, userId: 2, savedAt: '2026-12-28T09:00:00.000Z'};
    assert.equal(lastDraft([older, newer, otherAccount], 1), newer);
    assert.equal(lastDraft([otherAccount], 1), null);
});

test('chips follow the server and the draft on the phone', () => {
    const c = customer({sk_data: record('tracer_review'), sr_data: record('draft')});
    assert.deepEqual(moduleChips(c, [], true).map((x) => x.status), ['Terkirim', 'Draft', 'Belum diisi']);
    const gasIn = {...fullSk, module: 'gas-in' as const, values: {}, photos: {}};
    const other = {...gasIn, reff: '00999999'};
    assert.deepEqual(moduleChips(c, [other], true).map((x) => x.status), ['Terkirim', 'Draft', 'Belum diisi']);
    assert.deepEqual(moduleChips(c, [gasIn], true)[2], {label: 'Gas In', status: 'Draft'});
});
