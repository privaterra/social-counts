import { toCSV } from '../lib/csv.js';
import { fetchYouTubeViaAPI, validateYouTubeApiKey, validateOAuthToken, getOAuthURL } from '../lib/youtube-api.js';
import { checkWikipediaEnterprise, validateCredentials as validateWmeCredentials, login as wmeLogin } from '../lib/wikimedia-enterprise.js';
import { CK_PLATFORMS, normalizeAppOrigin, normalizeCount, fieldsOf, syncCkBridge } from '../lib/ck-bridge.js';
import { fetchMastodonProfile } from '../lib/mastodon.js';
import { isPrivateHost } from '../lib/hosts.js';

let stopRequested = false;

const processingState = {
  active: false,
  current: 0,
  toProcess: 0,
  allResults: [],
  logEnabled: false,
  logBuffer: [],
  logLastSent: 0,
  platformTimings: {},
};

function logV(msg) {
  if (!processingState.logEnabled) return;
  processingState.logBuffer.push(`[${new Date().toISOString()}] ${msg}`);
}

function drainLogLines() {
  const lines = processingState.logBuffer.slice(processingState.logLastSent);
  processingState.logLastSent = processingState.logBuffer.length;
  return lines;
}

// Earlier versions saved a Bluesky handle and app password that were never used; delete them.
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.remove(['blueskyHandle', 'blueskyAppPassword']);
});

// Keep the Congress Knowledge page script registered exactly while the option is on and allowed.
chrome.runtime.onInstalled.addListener(() => { syncCkBridge().catch(() => {}); });
chrome.runtime.onStartup.addListener(() => { syncCkBridge().catch(() => {}); });
chrome.permissions.onRemoved.addListener(() => { syncCkBridge().catch(() => {}); });

function isTrustedSender(sender) {
  return sender.id === chrome.runtime.id &&
    typeof sender.url === 'string' &&
    sender.url.startsWith(chrome.runtime.getURL(''));
}

// The page script on the app's own update page, and nothing else. Checked against the
// saved settings at the moment the message arrives, never against a remembered copy.
async function isCkSender(sender) {
  if (sender.id !== chrome.runtime.id) return false;
  if (sender.frameId !== 0 || !sender.tab || typeof sender.tab.id !== 'number') return false;
  const { ckEnabled, ckAppOrigin } = await chrome.storage.local.get({ ckEnabled: false, ckAppOrigin: '' });
  const origin = normalizeAppOrigin(ckAppOrigin);
  if (ckEnabled !== true || !origin) return false;
  // sender.url stays at the address the document was loaded at, while the app moves between
  // its pages with history.pushState; Chrome reflects that move in sender.tab.url. Both must be
  // on the saved address (pushState cannot change the origin), and the path is the tab's.
  let docUrl, tabUrl;
  try {
    docUrl = new URL(sender.url || '');
    tabUrl = new URL(sender.tab.url || '');
  } catch { return false; }
  return docUrl.origin === origin && tabUrl.origin === origin &&
    /^\/social-updates\/\d{1,12}\/?$/.test(tabUrl.pathname);
}

let ckBusy = false;

async function handleCk(message, sender) {
  if (!(await isCkSender(sender))) return { ok: false, reason: 'not_allowed' };

  if (message.action === 'ckHello') return { ok: true };

  if (message.action === 'ckWait') {
    const seconds = Math.min(120, Math.max(1, Number(message.seconds) || 1));
    await new Promise(r => setTimeout(r, seconds * 1000));
    return { ok: true };
  }

  // ckReadOne
  if (ckBusy || processingState.active) return { ok: false, reason: 'busy' };
  const platform = normalizePlatform(String(message.platform || '').slice(0, 20));
  const username = String(message.username || '').slice(0, 300);
  if (!CK_PLATFORMS.includes(platform) || !username) return { ok: false, reason: 'not_allowed' };
  ckBusy = true;
  try {
    return { ok: true, fields: fieldsOf(await readOneForCk(platform, username)) };
  } finally {
    ckBusy = false;
  }
}

// One account for an update page: the page is read as for a standalone run, with the same
// one retry. No saved key or sign-in is used, and nothing is stored or downloaded.
// Mastodon is read through the server's public lookup, with no tab, as in a CSV run.
async function readOneForCk(platform, username) {
  let data;
  try {
    const read = platform === 'mastodon'
      ? () => fetchMastodonProfile(username, { log: logV })
      : (opts) => scrapeProfile(platform, username, opts);
    data = await read();
    const nothing = d => (!d.followers || d.followers === 'N/A') && (!d.lastPosted || d.lastPosted === 'N/A');
    if (!data.error && nothing(data)) {
      const again = await read({ waitTime: 6000 });
      if (!again.error && !nothing(again)) data = again;
    }
  } catch (e) {
    data = { error: 'failed' };
  }
  return data;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message && (message.action === 'ckHello' || message.action === 'ckReadOne' || message.action === 'ckWait')) {
    handleCk(message, sender).then(sendResponse, () => sendResponse({ ok: false, reason: 'failed' }));
    return true;
  }
  // Content scripts run on third-party pages; only extension pages may drive the worker.
  if (!isTrustedSender(sender)) return false;
  if (message.action === 'processEntries') {
    stopRequested = false;
    processEntries(
      message.entries, message.settings, message.skipIndices || [],
      message.inputFileName || '', message.previousResultMap || {},
      message.logEnabled || false, message.inputSource === 'ck' ? 'ck' : '',
    ).then(sendResponse).catch(err => {
      processingState.active = false;
      sendResponse({
        results: [], stopped: true, rateLimitedPlatforms: [],
        logBuffer: [`FATAL ERROR: ${err.message}`],
        platformTimings: {},
        summary: { okCount: 0, errCount: 0, skipCount: 0, naCount: 0, processedCount: 0, toProcess: 0, elapsedMs: 0 },
        error: err.message,
      });
    });
    return true;
  }
  if (message.action === 'stopProcessing') {
    stopRequested = true;
    sendResponse({ stopped: true });
    return true;
  }
  if (message.action === 'getProcessingStatus') {
    getProcessingStatus().then(sendResponse);
    return true;
  }
  if (message.action === 'downloadCurrentResults') {
    downloadCurrentResults().then(sendResponse);
    return true;
  }
  if (message.action === 'getLog') {
    sendResponse({ log: processingState.logBuffer.slice() });
    return true;
  }
  if (message.action === 'checkLoginStatus') {
    checkLoginStatus().then(sendResponse);
    return true;
  }
  if (message.action === 'checkBlueskyProfile') {
    fetchBlueskyProfile(message.handle).then(sendResponse);
    return true;
  }
  if (message.action === 'checkWikipedia') {
    checkWikipedia(message.url).then(sendResponse);
    return true;
  }
  if (message.action === 'checkWebsite') {
    checkWebsite(message.url).then(sendResponse);
    return true;
  }
  if (message.action === 'validateYouTubeKey') {
    validateYouTubeApiKey(message.apiKey).then(sendResponse);
    return true;
  }
  if (message.action === 'youtubeOAuthLogin') {
    handleYouTubeOAuth(message.clientId).then(sendResponse);
    return true;
  }
  if (message.action === 'validateOAuthToken') {
    validateOAuthToken(message.token).then(sendResponse);
    return true;
  }
  if (message.action === 'validateWmeCredentials') {
    validateWmeCredentials(message.username, message.password).then(async (result) => {
      if (result.valid) {
        await chrome.storage.local.set({
          wmeUsername: message.username.toLowerCase(),
          wmePassword: message.password,
          wmeAccessToken: result.tokens.accessToken,
          wmeRefreshToken: result.tokens.refreshToken,
          wmeTokenObtainedAt: result.tokens.obtainedAt,
          wmeTokenExpiresIn: result.tokens.expiresIn,
          wmeEnabled: true,
        });
      }
      sendResponse(result);
    });
    return true;
  }
  if (message.action === 'refreshWmeToken') {
    (async () => {
      const data = await chrome.storage.local.get({
        wmeUsername: '', wmePassword: '', wmeRefreshToken: '',
      });
      if (!data.wmeUsername || !data.wmePassword) {
        sendResponse({ success: false, error: 'No credentials saved' });
        return;
      }
      try {
        const tokens = await wmeLogin(data.wmeUsername, data.wmePassword);
        await chrome.storage.local.set({
          wmeAccessToken: tokens.accessToken,
          wmeRefreshToken: tokens.refreshToken,
          wmeTokenObtainedAt: tokens.obtainedAt,
          wmeTokenExpiresIn: tokens.expiresIn,
        });
        sendResponse({ success: true });
      } catch (e) {
        sendResponse({ success: false, error: e.message });
      }
    })();
    return true;
  }
  return false;
});

async function handleYouTubeOAuth(clientId) {
  if (!clientId) return { success: false, error: 'No OAuth2 Client ID provided' };
  try {
    const redirectURL = chrome.identity.getRedirectURL();
    const state = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    const authURL = getOAuthURL(clientId, redirectURL, state);
    const responseURL = await chrome.identity.launchWebAuthFlow({
      url: authURL,
      interactive: true,
    });
    const url = new URL(responseURL);
    const hash = url.hash.substring(1);
    const params = new URLSearchParams(hash);
    if (params.get('state') !== state) {
      return { success: false, error: 'OAuth state mismatch' };
    }
    const accessToken = params.get('access_token');
    if (!accessToken) {
      return { success: false, error: 'No access token received from Google' };
    }
    await chrome.storage.local.set({
      youtubeOAuthToken: accessToken,
      youtubeAuthMethod: 'oauth2',
    });
    return { success: true };
  } catch (e) {
    const msg = e.message || String(e);
    if (msg.includes('user cancelled') || msg.includes('User interaction required')) {
      return { success: false, error: 'Sign-in was cancelled' };
    }
    return { success: false, error: msg };
  }
}

async function getProcessingStatus() {
  const data = await chrome.storage.local.get('resumeState');
  return {
    active: processingState.active,
    current: processingState.current,
    total: processingState.toProcess,
    hasResults: processingState.allResults.length > 0,
    hasResumeData: !!data.resumeState,
    resumeInfo: data.resumeState ? {
      completed: Object.values(data.resumeState.resultMap).filter(r => r.processStatus === 'ok').length,
      total: data.resumeState.entryCount,
      timestamp: data.resumeState.timestamp,
    } : null,
  };
}

async function downloadCurrentResults() {
  let results = processingState.allResults;
  if (results.length === 0) {
    const data = await chrome.storage.local.get('partialResults');
    results = data.partialResults || [];
  }
  if (results.length === 0) {
    const data = await chrome.storage.local.get('resumeState');
    if (data.resumeState?.resultMap) {
      results = Object.values(data.resumeState.resultMap);
    }
  }
  if (results.length === 0) return { success: false, reason: 'No results available' };

  const headers = ['Member', 'Platform', 'Username', 'Followers', 'Last Updated', 'Status', 'Process Status', 'Checked At'];
  const rows = results.map(r => ({
    'Member': r.member || '',
    'Platform': r.platform || '',
    'Username': r.username || '',
    'Followers': r.followers || 'N/A',
    'Last Updated': r.lastPosted || 'N/A',
    'Status': r.status || r.error || 'N/A',
    'Process Status': r.processStatus || 'N/A',
    'Checked At': r.checkedAt || '',
  }));

  const csv = toCSV(headers, rows);
  const dataUrl = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
  const settings = await chrome.storage.local.get({ defaultOutputFileName: 'social-counts-output.csv' });

  chrome.downloads.download({
    url: dataUrl,
    filename: settings.defaultOutputFileName,
    saveAs: true,
  });
  return { success: true };
}

async function checkLoginStatus() {
  const platforms = {
    'X / Twitter': {
      urls: ['https://x.com', 'https://twitter.com', 'https://www.x.com'],
      names: ['auth_token', 'ct0'],
    },
    'Instagram': {
      urls: ['https://www.instagram.com', 'https://instagram.com'],
      names: ['sessionid', 'ds_user_id'],
    },
    'Facebook': {
      urls: ['https://www.facebook.com', 'https://facebook.com'],
      names: ['c_user', 'xs'],
    },
    'YouTube / Google': {
      urls: ['https://www.youtube.com', 'https://accounts.google.com', 'https://youtube.com'],
      names: ['SID', 'SSID', 'LOGIN_INFO'],
    },
    'LinkedIn': {
      urls: ['https://www.linkedin.com', 'https://linkedin.com'],
      names: ['li_at', 'JSESSIONID'],
    },
  };

  const results = {};
  for (const [name, config] of Object.entries(platforms)) {
    let loggedIn = false;
    outer:
    for (const url of config.urls) {
      for (const cookieName of config.names) {
        try {
          const cookie = await chrome.cookies.get({ url, name: cookieName });
          if (cookie && cookie.value) {
            loggedIn = true;
            break outer;
          }
        } catch {
          // Cookie access may fail silently
        }
      }
    }
    results[name] = loggedIn;
  }
  return results;
}

const DEFAULT_PLATFORM_DELAYS = {
  x: 6, instagram: 8, facebook: 6, youtube: 5, linkedin: 10,
  bluesky: 1, wikipedia: 1, website: 1, mastodon: 1,
};

async function processEntries(entries, settings, skipIndices, inputFileName, previousResultMap, logEnabled, inputSource = '') {
  processingState.active = true;
  processingState.logEnabled = logEnabled;
  processingState.logBuffer = [];
  processingState.logLastSent = 0;
  processingState._startTime = Date.now();
  processingState.platformTimings = {};

  const fullResultMap = { ...previousResultMap };
  const results = [];
  const total = entries.length;
  const throttle = settings.throttleEnabled !== false;
  const platformDelays = settings.platformDelays || DEFAULT_PLATFORM_DELAYS;
  const skipSet = new Set(skipIndices);
  const rateLimitedPlatforms = new Set();
  const platformErrors = {};
  const platformThrottleMultiplier = {};
  let processedCount = 0;
  const toProcess = total - skipSet.size;
  let stopped = false;
  const youtubeAuthMethod = settings.youtubeAuthMethod || 'apikey';
  const youtubeCredential = youtubeAuthMethod === 'oauth2'
    ? (settings.youtubeOAuthToken || '')
    : (settings.youtubeApiKey || '');

  processingState.current = 0;
  processingState.toProcess = toProcess;
  processingState.allResults = Object.values(previousResultMap);

  logV('=== Processing Started ===');
  logV(`Total entries: ${total}, To process: ${toProcess}, Skipping: ${skipSet.size}`);
  logV(`Throttling: ${throttle ? 'enabled' : 'disabled'}`);
  if (throttle) logV(`Platform delays: ${JSON.stringify(platformDelays)}`);
  logV(`Input file: ${inputFileName}`);
  if (inputSource === 'ck') logV(`Source: Congress Knowledge export (${inputFileName})`);
  if (youtubeCredential) logV(`YouTube Data API: enabled (${youtubeAuthMethod})`);

  for (let i = 0; i < total; i++) {
    if (stopRequested) {
      stopped = true;
      logV(`--- Stopped by user at entry ${i + 1}/${total} ---`);
      break;
    }

    const entry = entries[i];
    const platform = normalizePlatform(entry.platform);

    if (skipSet.has(i)) continue;

    if (rateLimitedPlatforms.has(platform)) {
      const result = {
        _index: i, member: entry.member, platform: entry.platform, username: entry.username,
        followers: 'N/A', lastPosted: 'N/A', status: 'Skipped (Rate Limited)',
        processStatus: 'skipped', checkedAt: new Date().toISOString(),
      };
      results.push(result);
      fullResultMap[i] = result;
      processingState.allResults = Object.values(fullResultMap);
      processedCount++;
      processingState.current = processedCount;
      logV(`[${i + 1}/${total}] ${entry.member} (${entry.platform}) @${entry.username.replace(/^@/, '')} -> SKIPPED (platform rate-limited)`);

      trackPlatformTime(platform, 0);
      chrome.runtime.sendMessage({
        action: 'progressUpdate', current: processedCount, total: toProcess,
        entry: result, resultsSoFar: results.slice(), logLines: drainLogLines(),
      }).catch(() => {});
      continue;
    }

    const entryStart = Date.now();
    logV(`[${i + 1}/${total}] ${entry.member} (${entry.platform}) @${entry.username.replace(/^@/, '')}`);

    let result = { _index: i, member: entry.member, platform: entry.platform, username: entry.username };
    let isApiPlatform = false;

    try {
      if (platform === 'youtube' && youtubeCredential) {
        isApiPlatform = true;
        logV(`  -> YouTube ${youtubeAuthMethod === 'oauth2' ? 'OAuth2' : 'API Key'}: ${entry.username}`);
        const data = await fetchYouTubeViaAPI(entry.username, youtubeCredential, youtubeAuthMethod);
        Object.assign(result, data);
        logV(`  <- followers=${data.followers || 'N/A'}, error=${data.error || 'none'}`);
      } else if (platform === 'bluesky') {
        isApiPlatform = true;
        logV(`  -> Bluesky API: ${entry.username}`);
        const data = await fetchBlueskyProfile(entry.username);
        Object.assign(result, data);
        logV(`  <- followers=${data.followers || 'N/A'}, error=${data.error || 'none'}`);
      } else if (platform === 'mastodon') {
        isApiPlatform = true;
        logV(`  -> Mastodon API: ${entry.username}`);
        const data = await fetchMastodonProfile(entry.username, { log: logV });
        Object.assign(result, data);
        logV(`  <- followers=${data.followers || 'N/A'}, status=${data.status || 'N/A'}, error=${data.error || 'none'}`);
      } else if (platform === 'wikipedia') {
        isApiPlatform = true;
        let data;
        if (settings.wmeEnabled && settings.wmeUsername) {
          logV(`  -> Wikipedia Enterprise API: ${entry.username}`);
          data = await checkWikipediaEnterprise(entry.username, settings);
          if (data.fallback) {
            logV(`  <- Enterprise API unavailable, falling back to free API`);
            data = await checkWikipedia(entry.username);
          } else {
            logV(`  <- status=${data.status}, lastRevision=${data.lastPosted || 'N/A'} (enterprise)`);
          }
        } else {
          logV(`  -> Wikipedia API: ${entry.username}`);
          data = await checkWikipedia(entry.username);
        }
        if (!data.source) logV(`  <- status=${data.status}, lastRevision=${data.lastPosted || 'N/A'}`);
        Object.assign(result, data);
      } else if (platform === 'website') {
        isApiPlatform = true;
        logV(`  -> Website: ${entry.username}`);
        const data = await checkWebsite(entry.username);
        Object.assign(result, data);
        logV(`  <- status=${data.status}`);
      } else {
        const url = buildProfileURL(platform, entry.username);
        logV(`  -> Scrape ${platform}: ${url}`);
        const data = await scrapeProfile(platform, entry.username);
        Object.assign(result, data);
        logV(`  <- followers=${data.followers || 'N/A'}, lastPosted=${data.lastPosted || 'N/A'}, error=${data.error || 'none'}`);
      }
    } catch (e) {
      result.error = e.message;
      result.followers = 'Error';
      result.lastPosted = 'Error';
      result.status = 'Error';
      logV(`  EXCEPTION: ${e.message}`);
    }

    if (!isApiPlatform && !result.error &&
        (!result.followers || result.followers === 'N/A') &&
        (!result.lastPosted || result.lastPosted === 'N/A')) {
      logV(`  No data obtained, retrying with longer wait...`);
      try {
        const retryData = await scrapeProfile(platform, entry.username, { waitTime: 6000 });
        if (!retryData.error &&
            ((retryData.followers && retryData.followers !== 'N/A') ||
             (retryData.lastPosted && retryData.lastPosted !== 'N/A'))) {
          Object.assign(result, retryData);
          logV(`  Retry succeeded: followers=${retryData.followers || 'N/A'}, lastPosted=${retryData.lastPosted || 'N/A'}`);
        } else {
          logV(`  Retry: still no data`);
        }
      } catch (e) {
        logV(`  Retry failed: ${e.message}`);
      }
    }

    if (result.error && result.invalidInput) {
      delete result.invalidInput;
      result.processStatus = 'error';
      result.status = result.status || 'Invalid URL';
      logV(`  Status: ERROR (invalid input, not counted toward rate limiting)`);
    } else if (result.error) {
      result.processStatus = 'error';
      platformErrors[platform] = (platformErrors[platform] || 0) + 1;
      logV(`  Status: ERROR (${platform} errors: ${platformErrors[platform]})`);

      if (platformErrors[platform] >= 2 && !platformThrottleMultiplier[platform]) {
        platformThrottleMultiplier[platform] = 2;
        logV(`  Rate limiting suspected on ${entry.platform} - doubling delay`);
        chrome.runtime.sendMessage({
          action: 'progressUpdate', current: processedCount, total: toProcess,
          entry: { member: '---', platform: entry.platform, username: '---',
            status: `Rate limiting detected on ${entry.platform} - increasing delay` },
          isNotice: true, logLines: drainLogLines(),
        }).catch(() => {});
      }

      if (platformErrors[platform] >= 4) {
        rateLimitedPlatforms.add(platform);
        logV(`  ${entry.platform} flagged as RATE-LIMITED after ${platformErrors[platform]} consecutive errors`);
        chrome.runtime.sendMessage({
          action: 'progressUpdate', current: processedCount, total: toProcess,
          entry: { member: '---', platform: entry.platform, username: '---',
            status: `${entry.platform} flagged as rate-limited - skipping remaining entries` },
          isNotice: true, logLines: drainLogLines(),
        }).catch(() => {});
      }
    } else if (result.notObtained ||
               ((!result.followers || result.followers === 'N/A') &&
                (!result.lastPosted || result.lastPosted === 'N/A') &&
                !isApiPlatform)) {
      delete result.notObtained;
      result.processStatus = 'not_obtained';
      logV(`  Status: NOT_OBTAINED`);
    } else {
      result.processStatus = 'ok';
      platformErrors[platform] = 0;
      delete platformThrottleMultiplier[platform];
      logV(`  Status: OK`);
    }

    if (result.followers) result.followers = normalizeCount(result.followers);
    if (result.following) result.following = normalizeCount(result.following);
    if (result.likes) result.likes = normalizeCount(result.likes);

    result.checkedAt = new Date().toISOString();
    results.push(result);
    fullResultMap[i] = result;
    processingState.allResults = Object.values(fullResultMap);
    processedCount++;
    processingState.current = processedCount;

    const elapsed = Date.now() - entryStart;
    trackPlatformTime(platform, elapsed);
    logV(`  Completed in ${elapsed}ms`);

    chrome.runtime.sendMessage({
      action: 'progressUpdate', current: processedCount, total: toProcess,
      entry: result, resultsSoFar: results.slice(), logLines: drainLogLines(),
    }).catch(() => {});

    if (throttle && processedCount < toProcess && !stopRequested) {
      const baseDelay = (platformDelays[platform] ?? (isApiPlatform ? 1 : 5)) * 1000;
      const multiplier = platformThrottleMultiplier[platform] || 1;
      const delay = baseDelay * multiplier;
      logV(`  Throttle: ${delay}ms (base=${baseDelay}ms x${multiplier})`);
      await new Promise(r => setTimeout(r, delay));
    }

    if (processedCount % 5 === 0 || processedCount >= toProcess || stopRequested) {
      chrome.storage.local.set({
        resumeState: {
          inputFileName, inputSource, entryCount: total, entries,
          resultMap: { ...fullResultMap }, timestamp: Date.now(),
        },
      });
    }
  }

  const okCount = results.filter(r => r.processStatus === 'ok').length;
  const errCount = results.filter(r => r.processStatus === 'error').length;
  const skipCount = results.filter(r => r.processStatus === 'skipped').length;
  const naCount = results.filter(r => r.processStatus === 'not_obtained').length;
  const elapsed = Date.now() - processingState._startTime;
  const elapsedMin = Math.floor(elapsed / 60000);
  const elapsedSec = Math.round((elapsed % 60000) / 1000);

  logV('=== Processing Complete ===');
  logV(`Processed: ${processedCount}/${toProcess} | OK: ${okCount} | Errors: ${errCount} | Skipped: ${skipCount} | Not obtained: ${naCount}`);
  logV(`Stopped: ${stopped} | Elapsed: ${elapsedMin}m ${elapsedSec}s`);
  if (rateLimitedPlatforms.size > 0) {
    logV(`Rate-limited platforms: ${[...rateLimitedPlatforms].join(', ')}`);
  }

  processingState.active = false;

  return {
    results, stopped,
    rateLimitedPlatforms: [...rateLimitedPlatforms],
    logBuffer: processingState.logBuffer.slice(),
    platformTimings: { ...processingState.platformTimings },
    summary: { okCount, errCount, skipCount, naCount, processedCount, toProcess, elapsedMs: elapsed },
  };
}

function trackPlatformTime(platform, ms) {
  if (!processingState.platformTimings[platform]) {
    processingState.platformTimings[platform] = { count: 0, totalMs: 0, errors: 0, ok: 0, notObtained: 0, skipped: 0 };
  }
  processingState.platformTimings[platform].count++;
  processingState.platformTimings[platform].totalMs += ms;
}

async function scrapeProfile(platform, username, options = {}) {
  const waitTime = options.waitTime || 3000;
  const url = buildProfileURL(platform, username);
  if (!url) return { error: `Invalid or disallowed URL for ${platform}: ${username}`, invalidInput: true };

  logV(`    Opening tab: ${url}`);
  let tab;
  try {
    tab = await chrome.tabs.create({ url, active: false });
  } catch (e) {
    return { error: `Failed to create tab: ${e.message}` };
  }

  try {
    await new Promise((resolve) => {
      let done = false;
      const timer = setTimeout(() => {
        if (!done) { done = true; chrome.tabs.onUpdated.removeListener(onUpdate); logV('    Tab load timed out (20s)'); resolve(); }
      }, 20000);
      const onUpdate = (tabId, info) => {
        if (tabId === tab.id && info.status === 'complete') {
          if (!done) { done = true; clearTimeout(timer); chrome.tabs.onUpdated.removeListener(onUpdate); resolve(); }
        }
      };
      chrome.tabs.onUpdated.addListener(onUpdate);
    });

    logV(`    Tab loaded, waiting ${waitTime / 1000}s for content...`);
    await new Promise(r => setTimeout(r, waitTime));

    const platformKey = normalizePlatform(platform);
    let data;
    try {
      const response = await chrome.tabs.sendMessage(tab.id, {
        action: 'scrape',
        platform: platformKey,
      });
      data = response || { error: 'No response from content script' };
      logV(`    Content script responded: ${JSON.stringify(data).slice(0, 200)}`);
    } catch (e) {
      data = { error: `Scraping failed: ${e.message}` };
      logV(`    Content script error: ${e.message}`);
    }

    if (platformKey === 'x' && !data.error &&
        data.followers && data.followers !== 'N/A' &&
        (!data.lastPosted || data.lastPosted === 'N/A')) {
      logV(`    lastPosted missing, scrolling and retrying...`);
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => window.scrollBy(0, 800),
        });
        await new Promise(r => setTimeout(r, 2000));
        const retry = await chrome.tabs.sendMessage(tab.id, { action: 'scrape', platform: 'x' });
        if (retry?.lastPosted && retry.lastPosted !== 'N/A') {
          data.lastPosted = retry.lastPosted;
          logV(`    Scroll retry got lastPosted: ${data.lastPosted}`);
        } else {
          logV(`    Scroll retry: lastPosted still N/A`);
        }
      } catch (e) {
        logV(`    Scroll retry error: ${e.message}`);
      }
    }

    return data;
  } finally {
    try { await chrome.tabs.remove(tab.id); } catch {}
    logV(`    Tab closed`);
  }
}

function normalizePlatform(platform) {
  const p = platform.toLowerCase().trim();
  if (p === 'x' || p === 'twitter') return 'x';
  if (p === 'instagram') return 'instagram';
  if (p === 'facebook') return 'facebook';
  if (p === 'youtube') return 'youtube';
  if (p === 'linkedin') return 'linkedin';
  return p;
}

const PLATFORM_HOSTS = {
  x: ['x.com', 'twitter.com'],
  twitter: ['x.com', 'twitter.com'],
  instagram: ['instagram.com'],
  facebook: ['facebook.com'],
  youtube: ['youtube.com'],
  linkedin: ['linkedin.com'],
};

function buildProfileURL(platform, username) {
  const p = platform.toLowerCase().trim();
  let handle = username.replace(/^@/, '').trim();

  if (/^https?:\/\//i.test(handle)) {
    let parsed;
    try { parsed = new URL(handle); } catch { return null; }
    const allowed = PLATFORM_HOSTS[p] || [];
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol !== 'https:' ||
        !allowed.some(d => host === d || host.endsWith('.' + d))) {
      return null;
    }
    return parsed.href;
  }

  const encoded = encodeURIComponent(handle);

  switch (p) {
    case 'x':
    case 'twitter':
      return `https://x.com/${encoded}`;
    case 'instagram':
      return `https://www.instagram.com/${encoded}/`;
    case 'facebook':
      return `https://www.facebook.com/${encoded}`;
    case 'youtube':
      if (handle.startsWith('UC')) {
        return `https://www.youtube.com/channel/${encoded}`;
      }
      return `https://www.youtube.com/@${encoded}`;
    case 'linkedin':
      return `https://www.linkedin.com/in/${encoded}/`;
    default:
      return null;
  }
}

async function fetchBlueskyProfile(handle) {
  let cleanHandle = handle.replace(/^@/, '').trim();

  try {
    const apiUrl = `https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(cleanHandle)}`;
    logV(`    Bluesky API call: ${apiUrl}`);
    const resp = await fetch(apiUrl);
    if (!resp.ok) {
      logV(`    Bluesky API error: HTTP ${resp.status}`);
      if (resp.status === 400 || resp.status === 404) {
        let reason = 'Account Not Found';
        try {
          const errBody = await resp.json();
          if (errBody.message?.includes('resolve handle')) reason = 'Invalid Handle';
        } catch {}
        return { followers: 'N/A', lastPosted: 'N/A', status: reason };
      }
      return { error: `Bluesky API error: ${resp.status}`, followers: 'N/A', status: 'Error' };
    }
    const data = await resp.json();
    return {
      followers: String(data.followersCount ?? 'N/A'),
      following: String(data.followsCount ?? 'N/A'),
      posts: String(data.postsCount ?? 'N/A'),
      lastPosted: 'N/A',
      status: 'Active',
      displayName: data.displayName || '',
    };
  } catch (e) {
    logV(`    Bluesky fetch exception: ${e.message}`);
    return { error: e.message, followers: 'N/A', status: 'Error' };
  }
}

async function checkWikipedia(urlOrTitle) {
  let title;
  if (urlOrTitle.startsWith('http')) {
    const match = urlOrTitle.match(/\/wiki\/(.+)/);
    try {
      title = match ? decodeURIComponent(match[1]) : urlOrTitle;
    } catch {
      title = match ? match[1] : urlOrTitle;
    }
  } else {
    title = urlOrTitle;
  }

  try {
    const apiUrl = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&prop=revisions&rvprop=timestamp&rvlimit=1&format=json&origin=*`;
    // Wikimedia asks browser-based tools to identify themselves; unidentified traffic is throttled harder.
    const fetchOpts = {
      headers: { 'Api-User-Agent': `SocialCounts/${chrome.runtime.getManifest().version} (https://github.com/privaterra/social-counts)` },
    };
    logV(`    Wikipedia API call: ${apiUrl}`);
    let resp = await fetch(apiUrl, fetchOpts);
    if (resp.status === 429) {
      const retryAfter = parseInt(resp.headers.get('Retry-After'), 10);
      const waitMs = Math.min(Number.isFinite(retryAfter) ? retryAfter * 1000 : 3000, 10000);
      logV(`    Wikipedia rate limited (429), retrying once in ${waitMs}ms`);
      await new Promise(r => setTimeout(r, waitMs));
      resp = await fetch(apiUrl, fetchOpts);
    }
    if (!resp.ok) {
      return {
        error: `Wikipedia API error: HTTP ${resp.status}`,
        followers: 'N/A', lastPosted: 'N/A',
        status: resp.status === 429 ? 'Rate Limited' : `HTTP ${resp.status}`,
      };
    }
    const text = await resp.text();
    let data;
    try { data = JSON.parse(text); } catch {
      return { error: 'Wikipedia API returned a non-JSON response', followers: 'N/A', lastPosted: 'N/A', status: 'Invalid API response' };
    }
    const pages = data.query?.pages;
    if (!pages) return { error: 'No data', status: 'Not Found' };

    const pageId = Object.keys(pages)[0];
    if (pageId === '-1') {
      return { followers: 'N/A', lastPosted: 'N/A', status: 'Page Not Found' };
    }

    const page = pages[pageId];
    const lastRevision = page.revisions?.[0]?.timestamp || 'N/A';

    return {
      followers: 'N/A',
      lastPosted: lastRevision,
      status: 'Exists',
    };
  } catch (e) {
    logV(`    Wikipedia exception: ${e.message}`);
    return { error: e.message, status: 'Error' };
  }
}

async function checkWebsite(url) {
  if (!url.startsWith('http://') && !url.startsWith('https://')) url = 'https://' + url;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { error: `Invalid URL scheme: ${url}`, invalidInput: true, followers: 'N/A', lastPosted: 'N/A', status: 'Invalid URL scheme' };
    }
    if (isPrivateHost(parsed.hostname)) {
      return { error: `Private address not allowed: ${url}`, invalidInput: true, followers: 'N/A', lastPosted: 'N/A', status: 'Blocked (private address)' };
    }
    url = parsed.href;
  } catch {
    return { error: `Invalid URL: ${url}`, invalidInput: true, followers: 'N/A', lastPosted: 'N/A', status: 'Invalid URL' };
  }

  const fetchOpts = { mode: 'no-cors', credentials: 'omit' };
  logV(`    Website HEAD: ${url}`);
  try {
    await fetch(url, { ...fetchOpts, method: 'HEAD' });
    return { followers: 'N/A', lastPosted: 'N/A', status: 'Accessible' };
  } catch {
    try {
      logV(`    Website GET fallback: ${url}`);
      // no-cors responses are opaque (status 0), so any response at all means the site is reachable.
      await fetch(url, fetchOpts);
      return { followers: 'N/A', lastPosted: 'N/A', status: 'Accessible' };
    } catch (e) {
      logV(`    Website unreachable: ${e.message}`);
      return { followers: 'N/A', lastPosted: 'N/A', status: 'Unreachable', notObtained: true };
    }
  }
}
