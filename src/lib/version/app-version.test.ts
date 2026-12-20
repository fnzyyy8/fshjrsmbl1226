// Run: node --experimental-strip-types --test src/lib/version/app-version.test.ts
import assert from 'node:assert/strict';
import {test} from 'node:test';

import {isOlderVersion, updateStatus, type AppVersionInfo} from './app-version.ts';

const info = (overrides: Partial<AppVersionInfo> = {}): AppVersionInfo => ({
    latest_version: '1.5.0',
    min_version: null,
    download_url: 'https://example.com/app.apk',
    notes: null,
    ...overrides,
});

test('versions are compared number by number', () => {
    assert.equal(isOlderVersion('1.4.2', '1.5.0'), true);
    assert.equal(isOlderVersion('1.9.0', '1.10.0'), true);
    assert.equal(isOlderVersion('1.10.0', '1.9.0'), false);
    assert.equal(isOlderVersion('1.5.0', '1.5.0'), false);
    assert.equal(isOlderVersion('2.0.0', '1.9.9'), false);
    assert.equal(isOlderVersion('1.5.0', null), false);
});

test('no reminder when the app is up to date or nothing is published', () => {
    assert.equal(updateStatus('1.5.0', info()), 'none');
    assert.equal(updateStatus('1.4.2', info({latest_version: null, download_url: null})), 'none');
});

test('no reminder without a download link, even below the minimum version', () => {
    assert.equal(updateStatus('1.4.2', info({min_version: '1.5.0', download_url: null})), 'none');
});

test('optional above the minimum version, required below it', () => {
    assert.equal(updateStatus('1.4.2', info()), 'optional');
    assert.equal(updateStatus('1.4.2', info({min_version: '1.4.2'})), 'optional');
    assert.equal(updateStatus('1.4.1', info({min_version: '1.4.2'})), 'required');
});
