// Mastodon accounts through each server's public lookup. Shared by the service worker and the
// Node tests: no chrome.* call. Every server is its own host, so no host permission covers them;
// Mastodon's API answers any origin (Access-Control-Allow-Origin: *), which is what lets the
// service worker read it without one.

import { isPrivateHost } from './hosts.js';

export const PUBLIC_LOOKUPS_REFUSED = 'This Mastodon server does not allow public lookups.';
const TIMEOUT_MESSAGE = 'The Mastodon server did not answer in 20 seconds.';

// Mastodon names are letters, digits and _; other servers that speak its API also use . and -.
const USER = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}$/;
const DOMAIN = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;

function isServerName(host) {
  return DOMAIN.test(host) && !isPrivateHost(host);
}

const invalid = (status, why) => ({
  ok: false,
  result: { error: why, invalidInput: true, followers: 'N/A', lastPosted: 'N/A', status },
});

/**
 * '@user@instance', 'user@instance' or 'https://instance/@user' → { ok: true, user, instance }.
 * Anything else → { ok: false, result } with status 'Invalid Handle' or 'Invalid URL'.
 */
export function parseMastodonHandle(raw) {
  const text = String(raw ?? '').trim();
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    let url;
    try { url = new URL(text); } catch { return invalid('Invalid URL', 'Not a valid Mastodon profile link'); }
    const user = (url.pathname.match(/^\/@([^/]+)$/) || [])[1];
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash ||
        !isServerName(url.hostname) || !user || !USER.test(user)) {
      return invalid('Invalid URL', 'A Mastodon profile link must be https://server/@name');
    }
    return { ok: true, user, instance: url.hostname };
  }
  const m = text.match(/^@?([^@\s/]+)@([^@\s/]+)$/);
  const instance = m ? m[2].toLowerCase() : '';
  if (!m || !USER.test(m[1]) || !isServerName(instance)) {
    return invalid('Invalid Handle', 'A Mastodon handle needs its server: @name@server');
  }
  return { ok: true, user: m[1], instance };
}

const count = v => (Number.isInteger(v) && v >= 0 ? String(v) : 'N/A');
const dayOf = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/.test(v) ? v : 'N/A');

/**
 * One lookup answer → { fields, movedTo }. `fields` is what the results row gets; `movedTo`
 * is only for the log and never reaches the results or a Congress Knowledge page.
 */
export function mastodonResultFromLookup(httpStatus, body) {
  const none = { followers: 'N/A', lastPosted: 'N/A' };
  if (httpStatus === 404) return { fields: { ...none, status: 'Account Not Found' }, movedTo: null };
  if (httpStatus === 401 || httpStatus === 403) {
    return { fields: { ...none, error: PUBLIC_LOOKUPS_REFUSED, status: 'Error' }, movedTo: null };
  }
  if (httpStatus === 429) {
    return { fields: { ...none, error: 'The Mastodon server is limiting requests (HTTP 429).', status: 'Error' }, movedTo: null };
  }
  if (httpStatus !== 200 || !body || typeof body !== 'object' || Array.isArray(body)) {
    return { fields: { ...none, error: `The Mastodon lookup failed (HTTP ${httpStatus}).`, status: 'Error' }, movedTo: null };
  }
  if (body.suspended === true) {
    return { fields: { ...none, following: 'N/A', posts: 'N/A', status: 'Suspended' }, movedTo: null };
  }
  const fields = {
    followers: count(body.followers_count),
    following: count(body.following_count),
    posts: count(body.statuses_count),
    lastPosted: dayOf(body.last_status_at),
    status: 'Active',
  };
  let movedTo = null;
  if (body.moved) {
    fields.status = 'Moved';
    movedTo = typeof body.moved.acct === 'string' ? body.moved.acct.slice(0, 200) : 'an unnamed account';
  } else if (body.limited === true) {
    fields.status = 'Limited';
  }
  return { fields, movedTo };
}

/**
 * Reads one Mastodon account. `fetchImpl` and `log` are replaceable for tests.
 * One request, no redirects followed, no cookies, 20-second limit.
 */
export async function fetchMastodonProfile(username, { fetchImpl = globalThis.fetch, timeoutMs = 20000, log = () => {} } = {}) {
  const parsed = parseMastodonHandle(username);
  if (!parsed.ok) return parsed.result;

  const url = `https://${parsed.instance}/api/v1/accounts/lookup?acct=${encodeURIComponent(parsed.user)}`;
  log(`    Mastodon API call: ${url}`);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let resp;
    try {
      resp = await fetchImpl(url, {
        method: 'GET', redirect: 'error', credentials: 'omit', cache: 'no-store',
        headers: { Accept: 'application/json' }, signal: controller.signal,
      });
    } catch {
      // A missing Access-Control-Allow-Origin header, a redirect or no network all end here.
      const timedOut = controller.signal.aborted;
      log(`    Mastodon lookup failed: ${timedOut ? 'no answer in time' : 'refused (no public lookup, redirect or network)'}`);
      return { followers: 'N/A', lastPosted: 'N/A', status: 'Error', error: timedOut ? TIMEOUT_MESSAGE : PUBLIC_LOOKUPS_REFUSED };
    }
    log(`    Mastodon API answer: HTTP ${resp.status}`);
    let body = null;
    if (resp.status === 200) {
      try { body = await resp.json(); } catch { body = null; }
      if (!body && controller.signal.aborted) {
        return { followers: 'N/A', lastPosted: 'N/A', status: 'Error', error: TIMEOUT_MESSAGE };
      }
    }
    const { fields, movedTo } = mastodonResultFromLookup(resp.status, body);
    if (movedTo) log(`    Moved to ${movedTo}`);
    return fields;
  } finally {
    clearTimeout(timer);
  }
}
