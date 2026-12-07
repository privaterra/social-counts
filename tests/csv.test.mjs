import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neutralizeFormula, toCSV } from '../lib/csv.js';

test('neutralizeFormula leaves @handles and Mastodon handles alone', () => {
  for (const s of ['@aoc', '@sanders.senate.gov', '@repthompson@mastodon.social', '@first.last-1@social.example.org',
    '@a_b@c-d.e-f.social']) {
    assert.equal(neutralizeFormula(s), s);
  }
  assert.equal(neutralizeFormula('repthompson@mastodon.social'), 'repthompson@mastodon.social');
  assert.equal(neutralizeFormula('-12.5%'), '-12.5%');
});

test('neutralizeFormula still guards formulas', () => {
  for (const s of ['=1+1', '+1', '-x', '@SUM(A1:A2)', '@a@b', '@a@b.social(1)', '@a@b.social x', '@a@b..social!',
    '@a@b.social;=1', '\t1', '\r1', '@a@.social']) {
    assert.equal(neutralizeFormula(s), "'" + s, s);
  }
});

test('toCSV writes a Mastodon handle back unchanged', () => {
  const out = toCSV(['Member', 'Platform', 'Username'], [{ Member: 'Rep. A B (D-OR-03)', Platform: 'mastodon', Username: '@a@b.social' }]);
  assert.equal(out.split('\n')[1], 'Rep. A B (D-OR-03),mastodon,@a@b.social');
});
