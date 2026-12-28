import assert from 'node:assert/strict';
import {test} from 'node:test';

import {filledSlots} from '@/domains/drafts/completeness';
import {readyToSend} from '@/domains/drafts/dependents';
import {fullSk, photo, without} from '@/domains/drafts/fixtures';
import {type SyncPort, syncDraft} from '@/domains/drafts/sync';
import {draftKey, type FormDraft, hasUnsent} from '@/domains/drafts/types';
import type {ModuleDetail} from '@/domains/modules/types';

const key = draftKey(fullSk);
const no = {signaturePending: false};
const fail = (status: number, errors: Record<string, string[]> = {}) => Object.assign(new Error(`e${status}`), {status, errors});

type Record_ = { fields: Record<string, string>, photos: ModuleDetail['photos'], status: string, lock: string | null };

/** A phone with one draft and a server that behaves like the real one. */
function setup(draft: FormDraft, record: Partial<Record_> | null = null) {
    const calls: string[] = [];
    const bodies: { key: string, fields: Record<string, string> }[] = [];
    const drafts: Record<string, FormDraft | undefined> = {[key]: draft};
    const lost = new Set<string>();
    /** Errors thrown by the next call with that name. "after:" throws once the server did its work. */
    const errors: Record<string, unknown[]> = {};
    const server: { record: Record_ | null } = {
        record: record && {fields: {}, photos: {}, status: 'draft', lock: null, ...record},
    };
    let keys = 0;
    let urls = 0;
    const hooks: Record<string, () => void> = {};
    const step = (name: string) => {
        calls.push(name);
        hooks[name]?.();
        const error = errors[name]?.shift();
        if (error) throw error;
    };
    const after = (name: string) => {
        const error = errors[`after:${name}`]?.shift();
        if (error) throw error;
    };
    const access = {
        get: (k: string) => drafts[k],
        async update(k: string, change: (d: FormDraft) => FormDraft) {
            const d = drafts[k];
            if (d) drafts[k] = change(d);
        },
    };
    const port: SyncPort = {
        async create(_m, _r, fields, k) {
            bodies.push({key: k, fields});
            step('create');
            server.record = {fields, photos: {}, status: 'draft', lock: null};
            after('create');
            return 7;
        },
        async update(_m, _r, _id, fields) {
            step('update');
            server.record = {...server.record!, fields};
        },
        async detail() {
            step('detail');
            if (!server.record) throw fail(404);
            const {tanggal_instalasi, notes, isometric_source, pneumatic_start_at, ...materials} = server.record.fields;
            return {
                id: 7, tanggal: tanggal_instalasi ?? null, notes: notes ?? null, isometric_source, pneumatic_start_at,
                materials, photos: {...server.record.photos}, module_status: server.record.status, data_lock: server.record.lock,
            } as unknown as ModuleDetail;
        },
        async findRecordId() {
            step('find');
            return server.record ? 7 : null;
        },
        async uploadPhoto(_d, _id, slot) {
            step(`photo:${slot}`);
            server.record!.photos[slot] = {url: `u${++urls}`, status: 'draft', rejection_reason: null};
            after(`photo:${slot}`);
        },
        async submit() {
            step('submit');
            server.record!.status = 'tracer_review';
            after('submit');
        },
        photoExists: (path) => !lost.has(path),
        newKey: () => `k${++keys}`,
        now: () => '2026-12-28T04:00:00.000Z',
    };
    return {
        calls, bodies, lost, errors, server, hooks, access, port,
        draft: () => drafts[key]!,
        edit: (values: Record<string, string>) => access.update(key, (d) => ({
            ...d, values: {...d.values, ...values}, revision: d.revision + 1,
            ...(d.problem?.kind === 'validation' ? {problem: undefined} : {}),
        })),
        run: (opts: Partial<Parameters<typeof syncDraft>[3]> = {}) => syncDraft(key, port, access, {...no, ...opts}),
    };
}
const PHOTOS = ['photo:pneumatic_start', 'photo:pneumatic_finish', 'photo:valve', 'photo:isometrik_scan'];
const synced = async (patch: Partial<Record_> = {}) => {
    const t = setup(fullSk);
    await t.run();
    Object.assign(t.server.record!, patch);
    t.calls.length = 0;
    return t;
};

test('an incomplete draft sends nothing', async () => {
    const t = setup(without(fullSk, 'holding_time'));
    assert.equal(await t.run(), 'incomplete');
    assert.deepEqual(t.calls, []);
});

test('a new record is created, then its photos', async () => {
    const t = setup(fullSk);
    assert.equal(await t.run(), 'sent');
    assert.deepEqual(t.calls, ['create', 'detail', ...PHOTOS, 'detail']);
    assert.equal(t.draft().recordId, 7);
    assert.equal(t.draft().create, undefined);
    assert.equal(hasUnsent(t.draft()), false);
    assert.equal(t.draft().syncedAt, '2026-12-28T04:00:00.000Z');
    assert.equal(t.draft().base?.photos.valve.status, 'draft');
    t.calls.length = 0;
    assert.equal(await t.run(), 'nothing');
    assert.deepEqual(t.calls, []);
});

test('a lost answer repeats the same key and body', async () => {
    const t = setup(fullSk);
    t.errors['after:create'] = [fail(0)];
    assert.equal(await t.run(), 'offline');
    await t.edit({notes: 'baru'});
    assert.equal(await t.run(), 'sent');
    assert.deepEqual(t.bodies[1], t.bodies[0]);
    assert.equal(t.calls.includes('update'), true);
    assert.equal(t.server.record?.fields.notes, 'baru');
});

test('typing while sending stays unsent', async () => {
    const t = setup(fullSk);
    t.hooks['photo:valve'] = () => void t.edit({notes: 'baru'});
    assert.equal(await t.run(), 'sent');
    assert.equal(hasUnsent(t.draft()), true);
    assert.equal(t.draft().values.notes, 'baru');
    assert.equal(await t.run(), 'sent');
    assert.equal(t.server.record?.fields.notes, 'baru');
    assert.equal(hasUnsent(t.draft()), false);
});

test('an existing equal record is adopted without a question', async () => {
    const other = setup(fullSk);
    await other.run();
    const t = setup(fullSk, {fields: other.server.record!.fields});
    t.errors.create = [fail(422, {reff_id_pelanggan: ['sudah ada']})];
    assert.equal(await t.run(), 'sent');
    assert.equal(t.draft().recordId, 7);
    assert.equal(t.calls.includes('update'), false);
});

test('an existing different record asks', async () => {
    const other = setup(fullSk);
    await other.run();
    const t = setup(fullSk, {fields: {...other.server.record!.fields, tekanan_uji: '3.0'}});
    t.errors.create = [fail(409)];
    assert.equal(await t.run(), 'problem');
    assert.equal(t.draft().problem?.kind, 'conflict');
    assert.deepEqual(t.draft().problem?.conflicts?.map((c) => c.key), ['tekanan_uji']);
    assert.equal(t.calls.includes('update'), false);
});

test('a refused field is kept and a fix uses a new key', async () => {
    const t = setup(fullSk);
    t.errors.create = [fail(422, {tekanan_uji: ['Terlalu besar']})];
    assert.equal(await t.run(), 'problem');
    assert.equal(t.draft().problem?.kind, 'validation');
    assert.deepEqual(t.draft().problem?.fields, {tekanan_uji: ['Terlalu besar']});
    assert.equal(t.draft().problem?.message, 'Terlalu besar');
    await t.edit({tekanan_uji: '2'});
    assert.equal(await t.run(), 'sent');
    assert.notEqual(t.bodies[1].key, t.bodies[0].key);
    assert.equal(t.bodies[1].fields.tekanan_uji, '2');
});

test('refused fields are named as in the form', async () => {
    const t = setup(fullSk);
    t.errors.create = [fail(422, {tanggal_instalasi: ['a'], 'konversi.kompor': ['b']})];
    await t.run();
    assert.deepEqual(t.draft().problem?.fields, {tanggal: ['a'], konversi__kompor: ['b']});
});

test('a problem stops retries', async () => {
    const t = setup(fullSk);
    t.errors.create = [fail(422)];
    await t.run();
    t.calls.length = 0;
    assert.equal(await t.run(), 'problem');
    assert.deepEqual(t.calls, []);
});

test('404 on an existing record asks what to do', async () => {
    const t = await synced();
    t.server.record = null;
    await t.edit({notes: 'x'});
    assert.equal(await t.run(), 'problem');
    assert.equal(t.draft().problem?.kind, 'missing');
});

test('403 stops this draft', async () => {
    const t = await synced();
    await t.edit({notes: 'x'});
    t.errors.update = [fail(403)];
    assert.equal(await t.run(), 'problem');
    assert.equal(t.draft().problem?.kind, 'forbidden');
    assert.equal(t.draft().problem?.message, 'e403');
});

test('401, 429, 500 and no signal keep the draft waiting', async () => {
    for (const [status, outcome] of [[401, 'auth'], [429, 'server'], [500, 'server'], [0, 'offline']] as const) {
        const t = setup(fullSk);
        t.errors.create = [fail(status)];
        assert.equal(await t.run(), outcome);
        assert.equal(t.draft().problem, undefined);
        assert.equal(hasUnsent(t.draft()), true);
    }
});

test('a rejected record waits for the button', async () => {
    const t = await synced({status: 'rejected'});
    await t.edit({notes: 'x'});
    assert.equal(await t.run(), 'needs-submit');
    assert.deepEqual(t.calls, ['detail']);
    await t.access.update(key, (d) => ({
        ...d, revision: d.revision + 1, photos: {...d.photos, valve: photo({file: 'new.jpg', revision: d.revision + 1})},
    }));
    t.calls.length = 0;
    assert.equal(await t.run({submit: true}), 'sent');
    assert.deepEqual(t.calls, ['detail', 'update', 'photo:valve', 'submit', 'detail']);
    assert.equal(t.draft().base?.moduleStatus, 'tracer_review');
});

test('a record that is known to be rejected is not asked again without the button', async () => {
    const t = await synced({status: 'rejected'});
    await t.edit({notes: 'x'});
    await t.run();
    t.calls.length = 0;
    assert.equal(await t.run(), 'needs-submit');
    assert.deepEqual(t.calls, []);
});

test('locked data sends only photos', async () => {
    const t = await synced({lock: 'Terkunci'});
    await t.access.update(key, (d) => ({
        ...d, revision: d.revision + 1, photos: {...d.photos, valve: photo({file: 'new.jpg', revision: d.revision + 1})},
    }));
    assert.equal(await t.run(), 'sent');
    assert.deepEqual(t.calls, ['detail', 'photo:valve', 'detail']);
});

test('one failed photo does not resend the others', async () => {
    const t = setup(fullSk);
    t.errors['photo:valve'] = [fail(0)];
    assert.equal(await t.run(), 'offline');
    assert.equal(hasUnsent(t.draft()), true);
    t.calls.length = 0;
    assert.equal(await t.run(), 'sent');
    assert.deepEqual(t.calls, ['detail', 'photo:valve', 'photo:isometrik_scan', 'detail']);
});

test('a photo whose answer was lost is not sent twice', async () => {
    const t = setup(fullSk);
    t.errors['after:photo:valve'] = [fail(0)];
    await t.run();
    t.calls.length = 0;
    assert.equal(await t.run(), 'sent');
    assert.deepEqual(t.calls, ['detail', 'photo:isometrik_scan', 'detail']);
});

test('a photo replaced after a lost answer is not a conflict', async () => {
    const t = setup(fullSk);
    t.errors['after:photo:valve'] = [fail(0)];
    await t.run();
    await t.access.update(key, (d) => ({
        ...d, revision: d.revision + 1,
        photos: {...d.photos, valve: {...d.photos.valve, file: 'new.jpg', revision: d.revision + 1}},
    }));
    t.calls.length = 0;
    assert.equal(await t.run(), 'sent');
    assert.deepEqual(t.calls, ['detail', 'photo:valve', 'photo:isometrik_scan', 'detail']);
});

test('what the server does to the text right after a creation is no question, even when signed', async () => {
    const t = setup({...fullSk, values: {...fullSk.values, notes: 'ada'}});
    t.hooks.detail = () => {
        t.server.record!.fields = {...t.server.record!.fields, notes: 'Ada'};
    };
    assert.equal(await t.run({signaturePending: true}), 'sent');
    assert.equal(t.draft().values.notes, 'Ada');
});

test('a photo answered without photo_id stays unsent', async () => {
    const t = setup(fullSk);
    t.errors['photo:valve'] = [fail(500)];
    assert.equal(await t.run(), 'server');
    assert.equal(t.draft().photos.valve.uploadedRevision, 0);
});

test('a refused photo is a problem of its slot', async () => {
    const t = setup(fullSk);
    t.errors['photo:valve'] = [fail(422, {file: ['Foto terkunci']})];
    assert.equal(await t.run(), 'problem');
    assert.deepEqual(t.draft().problem?.fields, {valve: ['Foto terkunci']});
    assert.equal(t.draft().problem?.message, 'Foto terkunci');
});

test('a photo missing from the phone empties its slot', async () => {
    const t = setup({...fullSk, photos: {...fullSk.photos, valve: photo({file: 'gone.jpg'})}});
    t.lost.add('gone.jpg');
    assert.equal(await t.run(), 'sent');
    assert.equal(t.draft().photos.valve, undefined);
    assert.deepEqual(t.draft().lostPhotos, ['Valve SK']);
    assert.equal(t.draft().problem, undefined);
    assert.deepEqual(t.calls, ['create', 'detail', ...PHOTOS.filter((p) => p !== 'photo:valve'), 'detail']);
});

test('looking at an unchanged server is not a new send', async () => {
    const t = await synced();
    t.port.now = () => 'later';
    await t.run({refresh: true});
    assert.equal(t.draft().syncedAt, '2026-12-28T04:00:00.000Z');
    t.server.record!.fields = {...t.server.record!.fields, notes: 'dari web'};
    await t.run({refresh: true});
    assert.equal(t.draft().syncedAt, 'later');
});

test('a change made on the web is taken over on a refresh', async () => {
    const t = await synced();
    t.server.record!.fields = {...t.server.record!.fields, notes: 'dari web'};
    assert.equal(await t.run(), 'nothing');
    assert.equal(await t.run({refresh: true}), 'sent');
    assert.equal(t.draft().values.notes, 'dari web');
    assert.equal(hasUnsent(t.draft()), false);
    assert.deepEqual(t.calls, ['detail']);
});

/** Two photos were rejected and both are taken again. */
const repair = async () => {
    const t = await synced({status: 'rejected'});
    for (const slot of ['pneumatic_start', 'valve']) t.server.record!.photos[slot].status = 'tracer_rejected';
    await t.run({refresh: true});
    await t.access.update(key, (d) => ({
        ...d, revision: d.revision + 1, photos: {
            ...d.photos,
            pneumatic_start: photo({file: 'new1.jpg', revision: d.revision + 1}), valve: photo({file: 'new2.jpg', revision: d.revision + 1}),
        },
    }));
    t.calls.length = 0;
    return t;
};

test('a repair cut off halfway is finished and handed in by the next run', async () => {
    const t = await repair();
    t.errors['photo:valve'] = [fail(0)];
    assert.equal(await t.run({submit: true}), 'offline');
    assert.equal(t.draft().base?.photos.pneumatic_start.status, 'draft');
    assert.equal(filledSlots('sk', t.draft()).has('pneumatic_start'), true);
    // The server leaves "rejected" as soon as every rejected photo is replaced.
    t.hooks['photo:valve'] = () => {
        t.server.record!.status = 'draft';
    };
    t.errors.submit = [fail(500)];
    assert.equal(await t.run(), 'server');
    assert.equal(readyToSend(t.draft()), true);
    t.calls.length = 0;
    assert.equal(await t.run(), 'sent');
    assert.deepEqual(t.calls, ['detail', 'submit', 'detail']);
    assert.equal(t.draft().base?.moduleStatus, 'tracer_review');
    assert.equal(t.draft().submitPending, undefined);
});

test('a repair whose last answer was lost is not handed in twice', async () => {
    const t = await repair();
    t.errors['after:submit'] = [fail(0)];
    assert.equal(await t.run({submit: true}), 'offline');
    t.calls.length = 0;
    assert.equal(await t.run(), 'sent');
    assert.deepEqual(t.calls, ['detail']);
    assert.equal(hasUnsent(t.draft()), false);
    assert.equal(t.draft().submitPending, undefined);
});

test('a photo taken again although the first one did arrive makes way when it is locked', async () => {
    const t = await repair();
    t.server.record!.lock = 'Terkunci';
    t.errors['after:photo:valve'] = [fail(0)];
    await t.run({submit: true});
    await t.access.update(key, (d) => ({
        ...d, revision: d.revision + 1,
        photos: {...d.photos, valve: {...d.photos.valve, file: 'newer.jpg', revision: d.revision + 1}},
    }));
    t.errors['photo:valve'] = [fail(422)];
    assert.equal(await t.run(), 'sent');
    assert.equal(t.draft().photos.valve, undefined);
    assert.equal(t.draft().problem, undefined);
    assert.equal(t.draft().base?.moduleStatus, 'tracer_review');
});

test('data changed on the web after the customer signed on the phone is asked about', async () => {
    const t = await synced();
    t.server.record!.fields = {...t.server.record!.fields, tekanan_uji: '9'};
    assert.equal(await t.run({refresh: true, signaturePending: true}), 'problem');
    assert.deepEqual(t.draft().problem?.conflicts?.map((c) => c.key), ['tekanan_uji']);
});

test('a draft removed while sending ends quietly', async () => {
    const t = setup(fullSk);
    t.hooks.detail = () => {
        (t.access as {get: (k: string) => FormDraft | undefined}).get = () => undefined;
    };
    assert.equal(await t.run(), 'nothing');
});
