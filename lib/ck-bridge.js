// Shared by the dashboard, the service worker and the Node tests: no chrome.* call at the top level.

export const CK_SCRIPT_ID = 'ck-bridge';
export const CK_PLATFORMS = ['x', 'instagram', 'facebook', 'youtube', 'linkedin', 'mastodon'];

const CK_HOSTS = ['localhost', '127.0.0.1'];

/**
 * The app's address as the person typed it, or null. Only http://localhost:<port> and
 * http://127.0.0.1:<port> are accepted: no https, no other host, no user name, no path,
 * no query. An address with no port is accepted as it is.
 */
export function normalizeAppOrigin(text) {
  if (typeof text !== 'string' || text.length === 0 || text.length > 100) return null;
  let url;
  try { url = new URL(text.trim()); } catch { return null; }
  if (url.protocol !== 'http:') return null;
  if (!CK_HOSTS.includes(url.hostname)) return null;
  if (url.username || url.password) return null;
  if (url.pathname !== '/' || url.search || url.hash) return null;
  return url.origin;
}

/** 'http://localhost/*' for the permission. */
export function permissionPattern(origin) {
  return `http://${new URL(origin).hostname}/*`;
}

export function normalizeCount(raw) {
  if (raw == null || raw === 'N/A' || raw === 'Error' || raw === '') return raw;
  const str = String(raw).trim().replace(/,/g, '');
  const match = str.match(/^([\d.]+)\s*([KkMmBb]?)$/);
  if (!match) return raw;
  const num = parseFloat(match[1]);
  if (isNaN(num)) return raw;
  const suffix = match[2].toUpperCase();
  const multipliers = { '': 1, 'K': 1_000, 'M': 1_000_000, 'B': 1_000_000_000 };
  const multiplier = multipliers[suffix];
  if (multiplier == null) return raw;
  return String(Math.round(num * multiplier));
}

/**
 * What one reading becomes on the page: five short strings. `result` is what
 * scrapeProfile answered, after the retry; `invalidInput` says the address was refused.
 */
export function fieldsOf(result) {
  const failed = !!result.error;
  const invalid = failed && result.invalidInput === true;
  const count = normalizeCount(result.followers);
  const followers = /^\d{1,13}$/.test(String(count ?? '')) ? String(count) : 'N/A';
  const lastUpdated = typeof result.lastPosted === 'string' && result.lastPosted ? result.lastPosted.slice(0, 60) : 'N/A';
  const nothing = followers === 'N/A' && lastUpdated === 'N/A';
  const processStatus = failed ? 'error' : nothing ? 'not_obtained' : 'ok';

  let status = invalid ? 'Invalid URL' : failed ? 'Error' : String(result.status || 'N/A').slice(0, 60);
  // "Active" is what each scraper answers when it saw no reason to say otherwise. Where
  // nothing was read (a login wall, a page that did not load) it is not a finding, and
  // the app would take it to mean that the account works. Words that are findings
  // (Private, Suspended, Not Found) are sent as they are.
  if (processStatus !== 'ok' && status === 'Active') status = 'N/A';

  return { followers, lastUpdated, status, processStatus, checkedAt: new Date().toISOString() };
}

/** Makes what Chrome holds match the settings. Safe to call any number of times. */
export async function syncCkBridge() {
  const { ckEnabled, ckAppOrigin } = await chrome.storage.local.get({ ckEnabled: false, ckAppOrigin: '' });
  const origin = normalizeAppOrigin(ckAppOrigin);
  const granted = !!origin && await chrome.permissions.contains({ origins: [permissionPattern(origin)] });
  const held = await chrome.scripting.getRegisteredContentScripts({ ids: [CK_SCRIPT_ID] });
  const wanted = ckEnabled === true && granted;

  if (wanted) {
    const script = {
      id: CK_SCRIPT_ID,
      js: ['content/ck-bridge.js'],
      // Every page of the app's address: the app moves between pages without loading a document.
      matches: [permissionPattern(origin)],
      runAt: 'document_idle',
      allFrames: false,
      persistAcrossSessions: true,
    };
    if (held.length) await chrome.scripting.updateContentScripts([script]);
    else await chrome.scripting.registerContentScripts([script]);
  } else {
    if (held.length) await chrome.scripting.unregisterContentScripts({ ids: [CK_SCRIPT_ID] });
    // The permission was taken away in Chrome's own settings: the switch follows.
    if (ckEnabled === true && !granted) await chrome.storage.local.set({ ckEnabled: false });
  }
  return { enabled: wanted, granted, registered: wanted };
}
