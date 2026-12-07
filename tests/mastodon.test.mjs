import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseMastodonHandle, mastodonResultFromLookup, fetchMastodonProfile, PUBLIC_LOOKUPS_REFUSED,
} from '../lib/mastodon.js';
import { fieldsOf } from '../lib/ck-bridge.js';

test('the three Username forms become one lookup', () => {
  for (const text of ['@a@b.social', 'a@b.social', 'https://b.social/@a', '  @a@B.Social  ']) {
    assert.deepEqual(parseMastodonHandle(text), { ok: true, user: 'a', instance: 'b.social' }, text);
  }
  assert.deepEqual(parseMastodonHandle('@repthompson@mastodon.social'),
    { ok: true, user: 'repthompson', instance: 'mastodon.social' });
  assert.deepEqual(parseMastodonHandle('first.last-1@social.example.org'),
    { ok: true, user: 'first.last-1', instance: 'social.example.org' });
});

test('a name without its server is an Invalid Handle, not counted as an error', () => {
  for (const text of ['@repthompson', 'repthompson', '', '@a@localhost', '@a@10.0.0.1', '@a@b@c.social',
    '@a b@c.social', '@a@foo.local', '@a@b.lan', '@a@-b.social', '@a/x@b.social']) {
    const r = parseMastodonHandle(text);
    assert.equal(r.ok, false, text);
    assert.equal(r.result.status, 'Invalid Handle', text);
    assert.equal(r.result.invalidInput, true, text);
    assert.equal(r.result.followers, 'N/A');
  }
});

test('a link other than https://server/@name is an Invalid URL', () => {
  for (const text of [
    'http://b.social/@a',                 // http
    'https://192.168.1.5/@a',            // IP address
    'https://8.8.8.8/@a',                // any IP address
    'https://[::1]/@a',
    'https://b.social:8443/@a',          // port
    'https://localhost/@a',
    'https://b.internal/@a',
    'https://b.social/@a/with_replies',  // extra path
    'https://b.social/@a/',
    'https://b.social/users/a',
    'https://b.social/@a?x=1',
    'https://b.social/@a#top',
    'https://user:pw@b.social/@a',
    'ftp://b.social/@a',
    'javascript://b.social/@a',
  ]) {
    const r = parseMastodonHandle(text);
    assert.equal(r.ok, false, text);
    assert.equal(r.result.status, 'Invalid URL', text);
    assert.equal(r.result.invalidInput, true, text);
  }
});

const found = {
  id: '1', username: 'a', acct: 'a', display_name: 'A',
  followers_count: 1234, following_count: 56, statuses_count: 789, last_status_at: '2026-12-02',
};

test('answer: found', () => {
  assert.deepEqual(mastodonResultFromLookup(200, found), {
    fields: { followers: '1234', following: '56', posts: '789', lastPosted: '2026-12-02', status: 'Active' },
    movedTo: null,
  });
});

test('answer: found, never posted', () => {
  const { fields } = mastodonResultFromLookup(200, { ...found, last_status_at: null });
  assert.equal(fields.lastPosted, 'N/A');
  assert.equal(fields.status, 'Active');
});

test('answer: suspended', () => {
  assert.deepEqual(mastodonResultFromLookup(200, { ...found, suspended: true, followers_count: 0 }).fields,
    { followers: 'N/A', following: 'N/A', posts: 'N/A', lastPosted: 'N/A', status: 'Suspended' });
});

test('answer: limited', () => {
  const { fields } = mastodonResultFromLookup(200, { ...found, limited: true });
  assert.equal(fields.status, 'Limited');
  assert.equal(fields.followers, '1234');
});

test('answer: moved, the new handle goes to the log only', () => {
  const r = mastodonResultFromLookup(200, { ...found, moved: { acct: 'a@new.social' } });
  assert.equal(r.fields.status, 'Moved');
  assert.equal(r.fields.followers, '1234');
  assert.equal(r.movedTo, 'a@new.social');
  assert.ok(!JSON.stringify(r.fields).includes('new.social'));
});

test('answer: 404, 401, 403, 429 and others', () => {
  assert.deepEqual(mastodonResultFromLookup(404, null).fields,
    { followers: 'N/A', lastPosted: 'N/A', status: 'Account Not Found' });
  for (const code of [401, 403]) {
    const f = mastodonResultFromLookup(code, null).fields;
    assert.equal(f.status, 'Error');
    assert.equal(f.error, PUBLIC_LOOKUPS_REFUSED);
  }
  const limited = mastodonResultFromLookup(429, null).fields;
  assert.equal(limited.status, 'Error');
  assert.match(limited.error, /429/);
  assert.equal(mastodonResultFromLookup(500, null).fields.status, 'Error');
  assert.equal(mastodonResultFromLookup(200, null).fields.status, 'Error');
  assert.equal(mastodonResultFromLookup(200, [1]).fields.status, 'Error');
});

test('answer: odd counts and dates become N/A', () => {
  const { fields } = mastodonResultFromLookup(200,
    { followers_count: '12 <b>', following_count: -1, statuses_count: 1.5, last_status_at: '<img src=x>' });
  assert.deepEqual(fields, { followers: 'N/A', following: 'N/A', posts: 'N/A', lastPosted: 'N/A', status: 'Active' });
});

function stub(status, body, calls) {
  return async (url, opts) => {
    calls.push({ url, opts });
    return { status, json: async () => body };
  };
}

test('fetch: one GET to the lookup, no redirects, no cookies', async () => {
  const calls = [];
  const lines = [];
  const r = await fetchMastodonProfile('https://b.social/@a', { fetchImpl: stub(200, found, calls), log: l => lines.push(l) });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://b.social/api/v1/accounts/lookup?acct=a');
  assert.equal(calls[0].opts.method, 'GET');
  assert.equal(calls[0].opts.redirect, 'error');
  assert.equal(calls[0].opts.credentials, 'omit');
  assert.equal(r.status, 'Active');
  assert.equal(r.followers, '1234');
  assert.ok(lines.some(l => l.includes('HTTP 200')));
});

test('fetch: an invalid Username makes no request', async () => {
  const calls = [];
  const r = await fetchMastodonProfile('@a', { fetchImpl: stub(200, found, calls) });
  assert.equal(calls.length, 0);
  assert.equal(r.status, 'Invalid Handle');
  assert.equal(r.invalidInput, true);
});

test('fetch: moved is logged, and the row and page values never hold the new handle', async () => {
  const lines = [];
  const r = await fetchMastodonProfile('a@b.social',
    { fetchImpl: stub(200, { ...found, moved: { acct: 'a@new.social' } }, []), log: l => lines.push(l) });
  assert.equal(r.status, 'Moved');
  assert.ok(lines.some(l => l.includes('a@new.social')));
  assert.ok(!JSON.stringify(r).includes('new.social'));
  assert.ok(!JSON.stringify(fieldsOf(r)).includes('new.social'));
});

test('fetch: refused by the browser (no CORS header, redirect, no network)', async () => {
  const r = await fetchMastodonProfile('a@b.social', { fetchImpl: async () => { throw new TypeError('Failed to fetch'); } });
  assert.equal(r.status, 'Error');
  assert.equal(r.error, PUBLIC_LOOKUPS_REFUSED);
  assert.equal(fieldsOf(r).status, 'Error');
});

test('fetch: no answer in time', async () => {
  const hang = (url, { signal }) => new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
  });
  const r = await fetchMastodonProfile('a@b.social', { fetchImpl: hang, timeoutMs: 30 });
  assert.equal(r.status, 'Error');
  assert.match(r.error, /20 seconds/);
});

test('fetch: 404 and 429', async () => {
  assert.equal((await fetchMastodonProfile('a@b.social', { fetchImpl: stub(404, null, []) })).status, 'Account Not Found');
  const r = await fetchMastodonProfile('a@b.social', { fetchImpl: stub(429, null, []) });
  assert.equal(r.status, 'Error');
  assert.ok(r.error);
  assert.ok(!r.invalidInput, '429 counts toward the platform errors');
});

test('fieldsOf: the five page values of each answer', () => {
  assert.deepEqual(
    (({ checkedAt, ...rest }) => rest)(fieldsOf(mastodonResultFromLookup(200, found).fields)),
    { followers: '1234', lastUpdated: '2026-12-02', status: 'Active', processStatus: 'ok' });
  assert.equal(fieldsOf(mastodonResultFromLookup(200, { ...found, suspended: true }).fields).status, 'Suspended');
  assert.equal(fieldsOf(mastodonResultFromLookup(404, null).fields).status, 'Account Not Found');
});
