import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isCkExportName, outputNameFor, collectionNameFor, checkCkRows, READABLE_PLATFORMS } from '../lib/ck-file.js';
import { parseCSV } from '../lib/csv.js';
import { readFileSync } from 'node:fs';

test('names Congress Knowledge gives its export', () => {
  for (const n of ['120-social-media-list-2026_12_06_1.csv', '119-social-media-list-2026_01_31_12.csv',
    '1-social-media-list-2024_02_29_3.csv', '120-social-media-list-2026_12_06_1.CSV']) {
    assert.equal(isCkExportName(n), true, n);
  }
});

test('names that do not fit', () => {
  for (const n of [
    '120-social-media-list-2026_12_06.csv',     // no _<n>
    '120-social-media-list-2026_13_06_1.csv',   // month 13
    '120-social-media-list-2026_02_30_1.csv',   // no such day
    '120-social-media-list-2025_02_29_1.csv',   // not a leap year
    '120-social-media-list-2026_12_06_0.csv',   // counts from 1
    '120-media-list-2026_12_06_1.csv',          // other words
    '120-social-media-export-2026_12_06_1.csv',
    'social-media-list-2026_12_06_1.csv',       // no Congress
    '120-social-media-list-2026-12-06-1.csv',
    '120-social-media-list-2026_12_06_1.csv.txt',
    '120-social-media-list-2026_12_06_1 (1).csv',
    'sample-input.csv', '', null, undefined,
  ]) {
    assert.equal(isCkExportName(n), false, String(n));
  }
});

test('output name and collection', () => {
  assert.equal(outputNameFor('120-social-media-list-2026_12_06_1.csv'), '120-social-media-list-2026_12_06_1-counts.csv');
  assert.equal(outputNameFor('members.CSV'), 'members-counts.csv');
  assert.equal(outputNameFor(''), 'social-counts-output-counts.csv');
  assert.equal(collectionNameFor('120-social-media-list-2026_12_06_1.csv'), '120-social-media-list');
  assert.equal(collectionNameFor('119-social-media-list-2026_01_31_12.csv'), '119-social-media-list');
  assert.equal(collectionNameFor('members.csv'), null);
});

const H = ['Member', 'Platform', 'Username'];

test('checks: rows that fit give no warning', () => {
  const rows = [
    { member: 'Rep. Jane Doe (D-OR-03)', platform: 'X', username: '@a' },
    { member: 'Sen. John Roe (R-OR)', platform: 'mastodon', username: 'a@b.social' },
    { member: 'Del. Eleanor Holmes Norton (D-DC)', platform: 'website', username: 'https://x.gov' },
    { member: 'Res. Comm. Pablo Hernández (D-PR)', platform: 'Bluesky', username: 'a.bsky.social' },
    { member: 'Rep. Pat Doe (R-AK-AL)', platform: 'YouTube', username: 'x' },
    { member: 'Jordan Contact', platform: 'LinkedIn', username: 'x' },
    { member: 'Jane Smith (Press Office)', platform: 'Wikipedia', username: 'x' },
    { member: 'Pat O\'Neil', platform: 'twitter', username: 'x' },
  ];
  assert.deepEqual(checkCkRows(H, rows), []);
  for (const p of READABLE_PLATFORMS) assert.deepEqual(checkCkRows(H, [{ member: 'A', platform: p.toUpperCase() }]), []);
});

test('checks: headings', () => {
  assert.equal(checkCkRows(['Member', 'Platform', 'Username', 'Notes'], []).length, 1);
  assert.equal(checkCkRows(['Platform', 'Member', 'Username'], []).length, 1);
  assert.equal(checkCkRows(['member', 'platform', 'username'], []).length, 1);
  assert.match(checkCkRows(['Member', 'Username'], [])[0], /exactly Member, Platform, Username/);
});

test('checks: platforms and Member cells, by row number', () => {
  const rows = [
    { member: 'Rep. Jane Doe (D-OR-03)', platform: 'X' },   // row 2: fits
    { member: 'Rep. Jane Doe', platform: 'X' },             // row 3: title without (party-state)
    { member: 'Sen. A B (R-OR-02)', platform: 'x' },        // row 4: senator with a district
    { member: 'Jane Doe (D-OR-03)', platform: 'tiktok' },   // row 5: no title, and a platform not read
    { member: '', platform: 'x' },                           // row 6: empty
    { member: '=HYPERLINK("x")', platform: 'x' },           // row 7: formula
    { member: 'Rep. Jane Doe (d-or-03)', platform: '' },     // row 8: lower case, and no platform
  ];
  const w = checkCkRows(H, rows);
  const rowsWarned = w.map(s => Number(s.match(/^Row (\d+)/)[1]));
  assert.deepEqual(rowsWarned, [3, 4, 5, 5, 6, 7, 8, 8]);
  assert.match(w.find(s => s.startsWith('Row 5') && s.includes('Platform')), /"tiktok" is not one Social Counts reads/);
  assert.match(w.find(s => s.startsWith('Row 4')), /senator with a district/);
  assert.match(w.find(s => s.startsWith('Row 3')), /Capitol Hill form/);
});

test('the sample export is named and laid out as Congress Knowledge writes it', () => {
  const name = '120-social-media-list-2026_12_06_1.csv';
  assert.equal(isCkExportName(name), true);
  const { headers, rows } = parseCSV(readFileSync(new URL(`../sample/${name}`, import.meta.url), 'utf8'));
  assert.deepEqual(headers, H);
  assert.ok(rows.length >= 5);
  assert.deepEqual(checkCkRows(headers, rows), []);
  assert.ok(rows.some(r => r.platform.toLowerCase() === 'mastodon'));
});
