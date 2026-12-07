import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeAppOrigin, permissionPattern, normalizeCount, fieldsOf, CK_PLATFORMS, CK_SCRIPT_ID,
} from '../lib/ck-bridge.js';

test('normalizeAppOrigin accepts localhost and 127.0.0.1, with or without a port', () => {
  assert.equal(normalizeAppOrigin('http://localhost:3210'), 'http://localhost:3210');
  assert.equal(normalizeAppOrigin('http://127.0.0.1:3210'), 'http://127.0.0.1:3210');
  assert.equal(normalizeAppOrigin('http://localhost'), 'http://localhost');
  assert.equal(normalizeAppOrigin('http://LOCALHOST:3210/'), 'http://localhost:3210');
});

test('normalizeAppOrigin refuses every other form', () => {
  for (const text of [
    'https://localhost:3210',
    'http://localhost.example.com:3210',
    'http://user@localhost:3210',
    'http://user:pass@localhost:3210',
    'http://localhost:3210/x',
    'http://localhost:3210/?a=1',
    'http://localhost:3210/#top',
    'http://192.168.1.5:3210',
    'http://[::1]:3210',
    'localhost:3210',
    'ftp://localhost:3210',
    '',
    'http://localhost:3210/' + 'a'.repeat(80),
    'x'.repeat(101),
  ]) {
    assert.equal(normalizeAppOrigin(text), null, text);
  }
  assert.equal(normalizeAppOrigin(undefined), null);
  assert.equal(normalizeAppOrigin(3210), null);
});

test('permissionPattern names the host on every port', () => {
  assert.equal(permissionPattern('http://localhost:3210'), 'http://localhost/*');
  assert.equal(permissionPattern('http://127.0.0.1:8080'), 'http://127.0.0.1/*');
  assert.equal(permissionPattern('http://localhost'), 'http://localhost/*');
});

test('normalizeCount', () => {
  assert.equal(normalizeCount('1.2K'), '1200');
  assert.equal(normalizeCount('3M'), '3000000');
  assert.equal(normalizeCount('12,345'), '12345');
  assert.equal(normalizeCount('N/A'), 'N/A');
  assert.equal(normalizeCount('Error'), 'Error');
  assert.equal(normalizeCount(''), '');
});

test('constants', () => {
  assert.deepEqual(CK_PLATFORMS, ['x', 'instagram', 'facebook', 'youtube', 'linkedin', 'mastodon']);
  assert.ok(CK_PLATFORMS.includes('mastodon'));
  assert.equal(CK_SCRIPT_ID, 'ck-bridge');
});

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

test('fieldsOf: a full reading', () => {
  const f = fieldsOf({ followers: '12345', lastPosted: '2026-11-28T15:33:15.000Z', status: 'Active' });
  assert.deepEqual({ ...f, checkedAt: undefined }, {
    followers: '12345', lastUpdated: '2026-11-28T15:33:15.000Z', status: 'Active', processStatus: 'ok', checkedAt: undefined,
  });
  assert.match(f.checkedAt, ISO);
  assert.ok(Math.abs(Date.parse(f.checkedAt) - Date.now()) < 5000);
});

test('fieldsOf: 1.2K followers become 1200', () => {
  assert.equal(fieldsOf({ followers: '1.2K', lastPosted: 'N/A', status: 'Active' }).followers, '1200');
});

test('fieldsOf: a count it cannot read becomes N/A, never text with a digit and a letter', () => {
  for (const followers of ['12 followers', '1.2T', 'about 5', '99999999999999', -5, '1e6']) {
    const f = fieldsOf({ followers, lastPosted: '2026-11-20', status: 'Active' });
    assert.equal(f.followers, 'N/A', String(followers));
    assert.ok(f.followers === 'N/A' || /^\d+$/.test(f.followers));
  }
});

test('fieldsOf: nothing read with Active becomes status N/A and not_obtained', () => {
  const f = fieldsOf({ followers: 'N/A', lastPosted: 'N/A', status: 'Active' });
  assert.equal(f.status, 'N/A');
  assert.equal(f.processStatus, 'not_obtained');
  assert.equal(f.followers, 'N/A');
  assert.equal(f.lastUpdated, 'N/A');
});

test('fieldsOf: nothing read with Private stays Private', () => {
  const f = fieldsOf({ followers: 'N/A', lastPosted: 'N/A', status: 'Private' });
  assert.equal(f.status, 'Private');
  assert.equal(f.processStatus, 'not_obtained');
});

test('fieldsOf: an error sends Error, never the error text', () => {
  const f = fieldsOf({ error: 'Scraping failed: Could not establish connection. Receiving end does not exist.' });
  assert.equal(f.status, 'Error');
  assert.equal(f.processStatus, 'error');
  assert.equal(f.followers, 'N/A');
  assert.ok(!Object.values(f).some(v => v.includes('Receiving end')));
});

test('fieldsOf: an invalid address sends Invalid URL', () => {
  const f = fieldsOf({ error: 'Invalid or disallowed URL for youtube: https://example.com/x', invalidInput: true });
  assert.equal(f.status, 'Invalid URL');
  assert.equal(f.processStatus, 'error');
});

test('fieldsOf: a lastPosted longer than 60 characters is cut', () => {
  const f = fieldsOf({ followers: '10', lastPosted: 'x'.repeat(200), status: 'Active' });
  assert.equal(f.lastUpdated.length, 60);
});

test('fieldsOf: a long status is cut, and every value is a string', () => {
  const f = fieldsOf({ followers: 7, lastPosted: null, status: 'S'.repeat(100) });
  assert.equal(f.status.length, 60);
  for (const v of Object.values(f)) assert.equal(typeof v, 'string');
});
