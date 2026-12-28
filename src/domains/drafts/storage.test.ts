import assert from 'node:assert/strict';
import {test} from 'node:test';

import {fullSk, photo, withPhoto} from '@/domains/drafts/fixtures';
import {createDraftStorage, type DraftFiles, safeName} from '@/domains/drafts/storage';

/** The phone's folder as a map of paths. */
function memory(patch: Partial<DraftFiles> = {}) {
    const map = new Map<string, string>();
    const files: DraftFiles = {
        async list(dir) {
            const names = [...map.keys()].filter((p) => p.startsWith(`${dir}/`)).map((p) => p.slice(dir.length + 1).split('/')[0]);
            return [...new Set(names)];
        },
        async read(path) {
            return map.get(path) ?? null;
        },
        async write(path, text) {
            await Promise.resolve();
            map.set(path, text);
        },
        async move(from, to) {
            map.set(to, map.get(from) ?? '');
            map.delete(from);
        },
        async remove(path) {
            for (const key of [...map.keys()]) if (key === path || key.startsWith(`${path}/`)) map.delete(key);
        },
        async copyIn(uri, path) {
            map.set(path, uri);
        },
        exists: (path) => map.has(path),
        uri: (path) => `file:///${path}`,
        ...patch,
    };
    return {map, files};
}

const JSON_PATH = '1/00123456__sk.json';
const newer = {...fullSk, revision: 9};

test('a draft comes back as saved', async () => {
    const {files} = memory();
    await createDraftStorage(files).save(fullSk);
    assert.deepEqual(await createDraftStorage(files).loadAll(1), {drafts: [fullSk], broken: []});
});

test('a crash before the move keeps the newer copy', async () => {
    const {map, files} = memory();
    map.set(`${JSON_PATH}.tmp`, JSON.stringify(newer));
    assert.equal((await createDraftStorage(files).loadAll(1)).drafts[0].revision, 9);
    map.set(JSON_PATH, JSON.stringify(fullSk));
    const both = await createDraftStorage(files).loadAll(1);
    assert.deepEqual(both.drafts.map((d) => d.revision), [9]);
});

test('a half-written temporary file never replaces the draft', async () => {
    const {map, files} = memory();
    map.set(JSON_PATH, JSON.stringify(fullSk));
    map.set(`${JSON_PATH}.tmp`, '{"version":1,"rev');
    const r = await createDraftStorage(files).loadAll(1);
    assert.deepEqual(r, {drafts: [fullSk], broken: []});
});

test('an unreadable draft is set aside and reported', async () => {
    const {map, files} = memory();
    map.set(JSON_PATH, 'oops');
    const r = await createDraftStorage(files).loadAll(1);
    assert.deepEqual(r.drafts, []);
    assert.equal(r.broken.length, 1);
    assert.equal(map.get(`${JSON_PATH}.broken`), 'oops');
    assert.equal(map.has(JSON_PATH), false);
    // Reported once, not at every start.
    assert.deepEqual((await createDraftStorage(files).loadAll(1)).broken, []);
});

test('two saves in a row end with the last one', async () => {
    const {files} = memory();
    const storage = createDraftStorage(files);
    await Promise.all([storage.save(fullSk), storage.save(newer)]);
    assert.equal((await storage.loadAll(1)).drafts[0].revision, 9);
});

test('another account sees nothing', async () => {
    const {files} = memory();
    const storage = createDraftStorage(files);
    await storage.save(fullSk);
    assert.deepEqual((await storage.loadAll(2)).drafts, []);
});

test('a failed write is thrown and does not stop the next one', async () => {
    let full = true;
    const {map, files} = memory();
    const write = files.write;
    files.write = async (path, text) => {
        if (full) throw new Error('penuh');
        await write(path, text);
    };
    const storage = createDraftStorage(files);
    await assert.rejects(storage.save(fullSk), /penuh/);
    full = false;
    await storage.save(fullSk);
    assert.equal(map.has(JSON_PATH), true);
});

test('a replaced photo goes only after the draft points to the new one', async () => {
    const {map, files} = memory();
    const storage = createDraftStorage(files);
    const old = await storage.addPhoto(fullSk, 'valve', 1, 'file:///cache/a.JPG');
    await storage.save(withPhoto(fullSk, 'valve', photo({file: old})));
    const next = await storage.addPhoto(fullSk, 'valve', 2, 'file:///cache/b.jpg');
    assert.notEqual(old, next);
    assert.equal(storage.photoExists(old), true);
    await storage.save(withPhoto(fullSk, 'valve', photo({file: next, revision: 2})));
    assert.equal(storage.photoExists(old), false);
    assert.equal(map.get(next), 'file:///cache/b.jpg');
    assert.equal(storage.photoUri(next), `file:///${next}`);
});

test('removing a draft removes its photos, not those of another module', async () => {
    const {map, files} = memory();
    const storage = createDraftStorage(files);
    const file = await storage.addPhoto(fullSk, 'valve', 1, 'a.jpg');
    await storage.save(withPhoto(fullSk, 'valve', photo({file})));
    await storage.save({...fullSk, module: 'sr'});
    await storage.remove(fullSk);
    assert.deepEqual([...map.keys()], ['1/00123456__sr.json']);
});

test('reff ids that differ only by a symbol stay apart', () => {
    assert.notEqual(safeName('A/1'), safeName('A_1'));
    assert.equal(safeName('00-Ab9'), '00-Ab9');
    assert.match(safeName('A/1 ?'), /^[A-Za-z0-9._-]+$/);
});
