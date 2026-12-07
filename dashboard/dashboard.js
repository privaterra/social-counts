import { parseCSV, validateCSV, toCSV } from '../lib/csv.js';
import { getSettings, saveSetting, saveSettings } from '../lib/storage.js';
import {
  listCollections, createCollection, deleteCollection, renameCollection,
  setDefaultCollection, getDefaultCollection, upsertEntry, getEntry,
  getCollectionEntries, getCollectionEntryCount, saveRun, getLastRun, getRuns,
  exportAsJSON, exportAsCSV, exportAsSQL, importFromCSV, importFromJSON,
} from '../lib/database.js';
import { normalizeAppOrigin, permissionPattern, syncCkBridge } from '../lib/ck-bridge.js';
import { isCkExportName, outputNameFor, collectionNameFor, checkCkRows } from '../lib/ck-file.js';

let csvContent = null;
let parsedEntries = [];
let processingResults = [];
let startTime = null;
let resultMap = {};
let isResuming = false;
let resumeSkipIndices = [];
let logFileBuffer = [];
let logEnabled = false;
let activeCollection = '';
let lastRunSummary = null;
let lastPlatformTimings = null;
let csvHeaders = [];
let outputNameBeforeCk = null;
let runSource = null;

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
const show = (el) => { el.style.display = ''; };
const hide = (el) => { el.style.display = 'none'; };

const PLATFORM_DELAY_KEYS = [
  'x', 'instagram', 'facebook', 'youtube', 'linkedin',
  'bluesky', 'wikipedia', 'website', 'mastodon',
];
const API_DELAY_KEYS = ['bluesky', 'wikipedia', 'website', 'mastodon'];

const STATUS_ICONS = {
  success: '✓',
  error: '✗',
  skipped: '⏭',
  warning: '⚠',
  notice: 'ℹ',
};

document.addEventListener('DOMContentLoaded', async () => {
  await init();
  bindEvents();
});

async function init() {
  const settings = await getSettings();
  $('#input-file-name').value = settings.defaultInputFileName;
  $('#output-file-name').value = settings.defaultOutputFileName;
  $('#youtube-api-key').value = settings.youtubeApiKey || '';
  $('#yt-oauth-client-id').value = settings.youtubeOAuthClientId || '';

  const ytMethod = settings.youtubeAuthMethod || 'apikey';
  $(`#yt-method-${ytMethod}`).checked = true;
  updateYouTubeAuthVisibility();
  updateYouTubeOAuthStatus(settings);

  $('#throttle-enabled').checked = settings.throttleEnabled !== false;
  const delays = settings.platformDelays || {};
  for (const key of PLATFORM_DELAY_KEYS) {
    const el = $(`#delay-${key}`);
    if (el) el.value = delays[key] ?? (API_DELAY_KEYS.includes(key) ? 1 : 5);
  }
  updateThrottleVisibility();

  $('#resume-enabled').checked = settings.resumeEnabled !== false;

  $('#log-enabled').checked = settings.logEnabled === true;
  $('#log-file-name').value = settings.logFileName || 'social-counts-log.txt';
  logEnabled = settings.logEnabled === true;
  updateLogVisibility();

  $('#wme-enabled').checked = settings.wmeEnabled === true;
  $('#wme-username').value = settings.wmeUsername || '';
  $('#wme-password').value = settings.wmePassword || '';
  updateWmeVisibility();
  updateWmeTokenStatus(settings);
  updateWmeStatusBadge(settings);

  ckSavedOrigin = normalizeAppOrigin(settings.ckAppOrigin || '');
  ckSavedEnabled = settings.ckEnabled === true;
  $('#ck-enabled').checked = ckSavedEnabled;
  $('#ck-app-origin').value = settings.ckAppOrigin || 'http://localhost:3210';
  updateCkVisibility();
  refreshCkStatus();

  activeCollection = settings.defaultCollection || '';
  await refreshDbSelectors();

  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('action') === 'resume') {
    $('#welcome-screen').classList.remove('active');
    $('#options-screen').classList.add('active');

    const data = await chrome.storage.local.get('resumeState');
    const state = data.resumeState;
    if (state && state.entries && state.entries.length) {
      parsedEntries = state.entries;
      resultMap = state.resultMap || {};
      $('#input-file-name').value = state.inputFileName || '';
      if (state.inputSource === 'ck') {
        $('#ck-source').checked = true;
        applyCkSource();
      }
      startProcessing(true);
      return;
    }
  }

  checkLogins();
}

function bindEvents() {
  $('#btn-get-started').addEventListener('click', () => {
    $('#welcome-screen').classList.remove('active');
    $('#options-screen').classList.add('active');
  });

  // Tab navigation
  for (const btn of $$('.tab-btn')) {
    btn.addEventListener('click', () => {
      $$('.tab-btn').forEach(b => b.classList.remove('active'));
      $$('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      $(`#${btn.dataset.tab}`).classList.add('active');
      if (btn.dataset.tab === 'tab-database') refreshDbManagement();
      if (btn.dataset.tab === 'tab-report') refreshReport();
      if (btn.dataset.tab === 'tab-statistics') refreshStatistics();
    });
  }

  $('#btn-refresh-login').addEventListener('click', checkLogins);
  $('#btn-check-file').addEventListener('click', checkFile);
  $('#btn-save-input-default').addEventListener('click', saveInputDefault);
  $('#btn-save-output-default').addEventListener('click', saveOutputDefault);
  $('#btn-start').addEventListener('click', () => startProcessing(false));
  $('#btn-download').addEventListener('click', downloadResults);
  $('#btn-restart').addEventListener('click', restart);

  $('#throttle-enabled').addEventListener('change', updateThrottleVisibility);
  $('#btn-save-throttle').addEventListener('click', saveThrottleSettings);
  $('#btn-download-partial').addEventListener('click', downloadResults);
  $('#btn-stop').addEventListener('click', stopProcessing);

  $('#btn-resume').addEventListener('click', () => startProcessing(true));
  $('#btn-start-fresh').addEventListener('click', startFresh);

  $('#resume-enabled').addEventListener('change', handleResumeToggle);

  $('#log-enabled').addEventListener('change', handleLogToggle);
  $('#btn-save-log-default').addEventListener('click', saveLogDefault);
  $('#btn-download-log').addEventListener('click', downloadLog);

  $('#input-file-picker').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
      $('#input-file-name').value = file.name;
      resetValidation();
      $('#ck-source').checked = isCkExportName(file.name);
      applyCkSource();
    }
  });
  $('#ck-source').addEventListener('change', () => {
    applyCkSource();
    if (parsedEntries.length > 0) showCkChecks();
  });
  $('#btn-ck-collection').addEventListener('click', useCkCollection);

  // YouTube API
  $('#btn-save-yt-key').addEventListener('click', saveYouTubeApiKey);
  $('#btn-validate-yt-key').addEventListener('click', validateYouTubeKey);
  $('#btn-yt-oauth-login').addEventListener('click', youtubeOAuthLogin);
  $('#btn-save-yt-oauth').addEventListener('click', saveYouTubeOAuthSettings);
  for (const radio of $$('input[name="yt-auth-method"]')) {
    radio.addEventListener('change', updateYouTubeAuthVisibility);
  }

  // Wikimedia Enterprise API
  $('#wme-enabled').addEventListener('change', updateWmeVisibility);
  $('#btn-save-wme').addEventListener('click', saveWmeCredentials);
  $('#btn-refresh-wme').addEventListener('click', refreshWmeToken);

  // Congress Knowledge
  $('#ck-enabled').addEventListener('change', () => {
    if ($('#ck-enabled').checked) enableCk();
    else disableCk();
  });
  $('#btn-save-ck').addEventListener('click', enableCk);

  // Database selector on setup tab
  $('#db-select').addEventListener('change', () => {
    activeCollection = $('#db-select').value;
    saveSetting('defaultCollection', activeCollection);
    refreshCkCollectionOffer();
  });
  $('#btn-db-new').addEventListener('click', createNewDb);

  // Database management tab
  $('#db-manage-select').addEventListener('change', refreshDbInfo);
  $('#btn-db-create').addEventListener('click', createNewDb);
  $('#btn-db-rename').addEventListener('click', renameDb);
  $('#btn-db-set-default').addEventListener('click', setDbDefault);
  $('#btn-db-delete').addEventListener('click', deleteDb);
  $('#btn-export-json').addEventListener('click', () => exportDb('json'));
  $('#btn-export-csv').addEventListener('click', () => exportDb('csv'));
  $('#btn-export-sql').addEventListener('click', () => exportDb('sql'));

  // Database import
  $('#import-file-picker').addEventListener('change', updateImportButton);
  $('#import-db-target').addEventListener('change', updateImportButton);
  $('#btn-import-db').addEventListener('click', importDb);
  $('#btn-import-db-new').addEventListener('click', createNewImportDb);

  // Report tab
  $('#btn-download-issues').addEventListener('click', downloadIssuesCsv);

  // Statistics tab
  $('#top10-platform').addEventListener('change', renderTop10);
  $('#top10-chamber').addEventListener('change', renderTop10);
  $('#btn-save-stats').addEventListener('click', saveStatisticsReport);

  chrome.runtime.onMessage.addListener((message, sender) => {
    if (sender.id !== chrome.runtime.id || sender.tab) return;
    if (message.action === 'progressUpdate') {
      if (message.logLines && message.logLines.length > 0) {
        logFileBuffer.push(...message.logLines);
      }
      if (message.isNotice) {
        addLog(message.entry.status, 'notice');
        return;
      }
      updateProgress(message.current, message.total, message.entry);
      if (message.resultsSoFar) {
        for (const r of message.resultsSoFar) {
          if (r._index != null) resultMap[r._index] = r;
        }
        processingResults = buildFullResults();
        autoSaveResults(message.current, message.total);
        if (activeCollection && message.entry && message.entry._index != null) {
          storeEntryInDb(message.entry);
        }
      }
    }
  });
}

// === YouTube API ===
function updateYouTubeAuthVisibility() {
  const method = document.querySelector('input[name="yt-auth-method"]:checked')?.value || 'apikey';
  $('#yt-oauth-section').style.display = method === 'oauth2' ? '' : 'none';
  $('#yt-apikey-section').style.display = method === 'apikey' ? '' : 'none';

  try {
    const redirectURL = chrome.identity.getRedirectURL();
    $('#yt-redirect-url').textContent = redirectURL;
  } catch {
    $('#yt-redirect-url').textContent = '(unable to determine — load as Chrome extension)';
  }
}

function updateYouTubeOAuthStatus(settings) {
  const statusEl = $('#yt-oauth-status');
  if (settings.youtubeAuthMethod === 'oauth2' && settings.youtubeOAuthToken) {
    statusEl.textContent = 'Signed in';
    statusEl.style.color = 'var(--success)';
  } else {
    statusEl.textContent = '';
  }
}

async function saveYouTubeApiKey() {
  const key = $('#youtube-api-key').value.trim();
  await saveSettings({ youtubeApiKey: key, youtubeAuthMethod: 'apikey' });
  const msgEl = $('#youtube-api-msg');
  msgEl.className = 'msg show success';
  msgEl.textContent = key ? 'YouTube API key saved.' : 'YouTube API key cleared.';
  setTimeout(() => msgEl.classList.remove('show'), 3000);
}

async function validateYouTubeKey() {
  const key = $('#youtube-api-key').value.trim();
  const msgEl = $('#youtube-api-msg');
  if (!key) {
    msgEl.className = 'msg show error';
    msgEl.textContent = 'Enter an API key first.';
    setTimeout(() => msgEl.classList.remove('show'), 3000);
    return;
  }
  msgEl.className = 'msg show info';
  msgEl.textContent = 'Validating...';
  const result = await chrome.runtime.sendMessage({ action: 'validateYouTubeKey', apiKey: key });
  if (result.valid) {
    msgEl.className = 'msg show success';
    msgEl.textContent = result.warning ? result.warning : 'API key is valid.';
  } else {
    msgEl.className = 'msg show error';
    msgEl.textContent = result.error;
    if (result.needsOAuth) {
      $('#yt-method-oauth2').checked = true;
      updateYouTubeAuthVisibility();
    }
  }
  setTimeout(() => msgEl.classList.remove('show'), 8000);
}

async function youtubeOAuthLogin() {
  const clientId = $('#yt-oauth-client-id').value.trim();
  const msgEl = $('#youtube-api-msg');
  if (!clientId) {
    msgEl.className = 'msg show error';
    msgEl.textContent = 'Enter your OAuth2 Client ID first.';
    setTimeout(() => msgEl.classList.remove('show'), 3000);
    return;
  }
  msgEl.className = 'msg show info';
  msgEl.textContent = 'Opening Google Sign-In...';

  const result = await chrome.runtime.sendMessage({ action: 'youtubeOAuthLogin', clientId });
  if (result.success) {
    msgEl.className = 'msg show success';
    msgEl.textContent = 'Signed in successfully. YouTube API access is now active.';
    await saveSetting('youtubeOAuthClientId', clientId);
    const settings = await getSettings();
    updateYouTubeOAuthStatus(settings);
  } else {
    msgEl.className = 'msg show error';
    msgEl.textContent = `Sign-in failed: ${result.error}`;
  }
  setTimeout(() => msgEl.classList.remove('show'), 5000);
}

async function saveYouTubeOAuthSettings() {
  const clientId = $('#yt-oauth-client-id').value.trim();
  await saveSettings({
    youtubeOAuthClientId: clientId,
    youtubeAuthMethod: 'oauth2',
  });
  const msgEl = $('#youtube-api-msg');
  msgEl.className = 'msg show success';
  msgEl.textContent = 'OAuth2 settings saved. Click "Sign in with Google" to authenticate.';
  setTimeout(() => msgEl.classList.remove('show'), 3000);
}

// === Wikimedia Enterprise API ===
function updateWmeStatusBadge(settings) {
  const badge = $('#wme-api-status');
  if (!badge) return;
  if (settings.wmeEnabled && settings.wmeAccessToken) {
    badge.textContent = 'Active';
    badge.className = 'status-badge logged-in';
  } else if (settings.wmeEnabled) {
    badge.textContent = 'No Token';
    badge.className = 'status-badge logged-out';
  } else {
    badge.textContent = 'Disabled';
    badge.className = 'status-badge';
  }
}

function updateWmeVisibility() {
  const enabled = $('#wme-enabled').checked;
  $('#wme-credentials-section').style.display = enabled ? '' : 'none';
}

function updateWmeTokenStatus(settings) {
  const statusEl = $('#wme-token-status');
  if (!statusEl) return;
  if (settings.wmeEnabled && settings.wmeAccessToken && settings.wmeTokenObtainedAt) {
    const expiryMs = settings.wmeTokenObtainedAt + (settings.wmeTokenExpiresIn * 1000);
    const now = Date.now();
    if (now < expiryMs) {
      const hoursLeft = Math.round((expiryMs - now) / 3600000);
      statusEl.textContent = `Token valid (expires in ~${hoursLeft}h). Auto-refreshes during processing.`;
      statusEl.style.color = 'var(--success)';
    } else {
      statusEl.textContent = 'Token expired. Click "Refresh Token" or it will auto-refresh on next run.';
      statusEl.style.color = 'var(--warning, orange)';
    }
  } else if (settings.wmeEnabled && settings.wmeUsername) {
    statusEl.textContent = 'No active token. Save & Validate to log in.';
    statusEl.style.color = '';
  } else {
    statusEl.textContent = '';
  }
}

async function saveWmeCredentials() {
  const username = $('#wme-username').value.trim();
  const password = $('#wme-password').value.trim();
  const enabled = $('#wme-enabled').checked;
  const msgEl = $('#wme-api-msg');

  if (!enabled) {
    await saveSettings({ wmeEnabled: false });
    msgEl.className = 'msg show info';
    msgEl.textContent = 'Wikimedia Enterprise API disabled.';
    setTimeout(() => msgEl.classList.remove('show'), 3000);
    return;
  }

  if (!username || !password) {
    msgEl.className = 'msg show error';
    msgEl.textContent = 'Enter both username and password.';
    setTimeout(() => msgEl.classList.remove('show'), 3000);
    return;
  }

  msgEl.className = 'msg show info';
  msgEl.textContent = 'Validating credentials...';

  const result = await chrome.runtime.sendMessage({
    action: 'validateWmeCredentials', username, password,
  });

  if (result.valid) {
    msgEl.className = 'msg show success';
    msgEl.textContent = 'Credentials valid. Access token obtained. Wikimedia Enterprise API is active.';
    const settings = await getSettings();
    updateWmeTokenStatus(settings);
    updateWmeStatusBadge(settings);
  } else {
    msgEl.className = 'msg show error';
    msgEl.textContent = `Validation failed: ${result.error}`;
  }
  setTimeout(() => msgEl.classList.remove('show'), 8000);
}

async function refreshWmeToken() {
  const msgEl = $('#wme-api-msg');
  msgEl.className = 'msg show info';
  msgEl.textContent = 'Refreshing token...';

  const result = await chrome.runtime.sendMessage({ action: 'refreshWmeToken' });
  if (result.success) {
    msgEl.className = 'msg show success';
    msgEl.textContent = 'Token refreshed successfully.';
    const settings = await getSettings();
    updateWmeTokenStatus(settings);
  } else {
    msgEl.className = 'msg show error';
    msgEl.textContent = `Refresh failed: ${result.error}`;
  }
  setTimeout(() => msgEl.classList.remove('show'), 5000);
}

// === Congress Knowledge ===
// Known synchronously, so the click handlers can ask Chrome for the permission before any await.
let ckSavedOrigin = null;
let ckSavedEnabled = false;

function updateCkVisibility(forceShow = false) {
  $('#ck-settings-section').style.display = ($('#ck-enabled').checked || forceShow) ? '' : 'none';
}

function showCkMsg(text, type) {
  const msgEl = $('#ck-msg');
  msgEl.className = `msg show ${type}`;
  msgEl.textContent = text;
  setTimeout(() => msgEl.classList.remove('show'), 8000);
}

async function refreshCkStatus() {
  const statusEl = $('#ck-status');
  try {
    const { ckEnabled: wasOn } = await chrome.storage.local.get({ ckEnabled: false });
    const result = await syncCkBridge();
    ckSavedEnabled = result.enabled;
    $('#ck-enabled').checked = result.enabled;
    let missing = false;
    if (result.enabled) {
      statusEl.textContent = `On. Permission granted for ${ckSavedOrigin}, and the page script is registered.`;
    } else if (wasOn && !result.granted) {
      missing = true;
      statusEl.textContent = 'The permission is missing. Press Save to ask for it again.';
    } else {
      statusEl.textContent = 'Off.';
    }
    updateCkVisibility(missing);
  } catch (e) {
    statusEl.textContent = `Could not check the Congress Knowledge option: ${e.message}`;
  }
}

function enableCk() {
  const origin = normalizeAppOrigin($('#ck-app-origin').value);
  if (!origin) {
    $('#ck-enabled').checked = ckSavedEnabled;
    updateCkVisibility(true);
    showCkMsg('The address must start with http://localhost or http://127.0.0.1 and may hold a port, such as http://localhost:3210.', 'error');
    return;
  }
  const oldOrigin = ckSavedOrigin;
  const otherHost = oldOrigin && new URL(oldOrigin).hostname !== new URL(origin).hostname ? oldOrigin : null;

  // Must be the first asynchronous call in the click handler: Chrome only asks while the click is in hand.
  chrome.permissions.request({ origins: [permissionPattern(origin)] }).then(async (granted) => {
    if (!granted) {
      $('#ck-enabled').checked = false;
      await chrome.storage.local.set({ ckEnabled: false });
      await syncCkBridge();
      if (oldOrigin) await chrome.permissions.remove({ origins: [permissionPattern(oldOrigin)] }).catch(() => {});
      showCkMsg('Chrome\'s permission for that address was not given, so the option is off.', 'error');
    } else {
      await saveSettings({ ckEnabled: true, ckAppOrigin: origin });
      ckSavedOrigin = origin;
      $('#ck-app-origin').value = origin;
      $('#ck-enabled').checked = true;
      await syncCkBridge();
      if (otherHost) await chrome.permissions.remove({ origins: [permissionPattern(otherHost)] }).catch(() => {});
      showCkMsg('Saved. Open an update page of Congress Knowledge and press Start in the Social Counts bar.', 'success');
    }
    await refreshCkStatus();
  }).catch((e) => {
    $('#ck-enabled').checked = ckSavedEnabled;
    updateCkVisibility(true);
    showCkMsg(`Could not ask Chrome for the permission: ${e.message}`, 'error');
  });
}

async function disableCk() {
  await chrome.storage.local.set({ ckEnabled: false });
  await syncCkBridge();
  if (ckSavedOrigin) {
    await chrome.permissions.remove({ origins: [permissionPattern(ckSavedOrigin)] }).catch(() => {});
  }
  showCkMsg('Switched off. The page script and the permission for the address were removed.', 'info');
  await refreshCkStatus();
}

// === Database ===
async function refreshDbSelectors() {
  const collections = await listCollections();
  const defCol = await getDefaultCollection();

  for (const sel of ['#db-select', '#db-manage-select']) {
    const select = $(sel);
    const current = select.value;
    const opts = sel === '#db-select'
      ? '<option value="">-- None (don\'t save to database) --</option>'
      : '<option value="">-- Select --</option>';
    select.innerHTML = opts + collections.map(c =>
      `<option value="${esc(c.name)}"${c.isDefault ? ' class="default-opt"' : ''}>${esc(c.name)}${c.isDefault ? ' (default)' : ''}</option>`
    ).join('');
    if (current) select.value = current;
  }

  if (activeCollection) {
    $('#db-select').value = activeCollection;
  } else if (defCol) {
    activeCollection = defCol.name;
    $('#db-select').value = defCol.name;
    await saveSetting('defaultCollection', defCol.name);
  }

  await refreshImportSelector();
}

async function createNewDb() {
  const name = prompt('Enter a name for the new database:');
  if (!name || !name.trim()) return;
  const trimmed = name.trim();
  try {
    await createCollection(trimmed);
    activeCollection = trimmed;
    await saveSetting('defaultCollection', trimmed);
    await refreshDbSelectors();
    $('#db-select').value = trimmed;
    $('#db-manage-select').value = trimmed;
    refreshDbInfo();
  } catch (e) {
    alert(`Failed to create database: ${e.message}`);
  }
}

async function refreshDbManagement() {
  await refreshDbSelectors();
  refreshDbInfo();
}

async function refreshDbInfo() {
  const name = $('#db-manage-select').value;
  const hasSelection = !!name;
  $('#btn-db-rename').disabled = !hasSelection;
  $('#btn-db-set-default').disabled = !hasSelection;
  $('#btn-db-delete').disabled = !hasSelection;
  $('#btn-export-json').disabled = !hasSelection;
  $('#btn-export-csv').disabled = !hasSelection;
  $('#btn-export-sql').disabled = !hasSelection;

  if (!hasSelection) {
    hide($('#db-info'));
    return;
  }

  const entryCount = await getCollectionEntryCount(name);
  const runs = await getRuns(name);
  const collections = await listCollections();
  const col = collections.find(c => c.name === name);

  $('#db-entry-count').textContent = entryCount;
  $('#db-run-count').textContent = runs.length;
  $('#db-is-default').textContent = col?.isDefault ? 'Yes' : 'No';
  show($('#db-info'));
}

async function renameDb() {
  const oldName = $('#db-manage-select').value;
  if (!oldName) return;
  const newName = prompt(`Rename "${oldName}" to:`, oldName);
  if (!newName || !newName.trim() || newName.trim() === oldName) return;
  await renameCollection(oldName, newName.trim());
  if (activeCollection === oldName) activeCollection = newName.trim();
  await refreshDbSelectors();
  $('#db-manage-select').value = newName.trim();
  refreshDbInfo();
}

async function setDbDefault() {
  const name = $('#db-manage-select').value;
  if (!name) return;
  await setDefaultCollection(name);
  await refreshDbSelectors();
  $('#db-manage-select').value = name;
  refreshDbInfo();
}

async function deleteDb() {
  const name = $('#db-manage-select').value;
  if (!name) return;
  if (!confirm(`Delete database "${name}" and all its entries? This cannot be undone.`)) return;
  await deleteCollection(name);
  if (activeCollection === name) {
    activeCollection = '';
    await saveSetting('defaultCollection', '');
  }
  await refreshDbSelectors();
  refreshDbInfo();
}

async function exportDb(format) {
  const name = $('#db-manage-select').value;
  if (!name) return;

  let content, mimeType, ext;
  if (format === 'json') {
    content = await exportAsJSON(name);
    mimeType = 'application/json';
    ext = 'json';
  } else if (format === 'csv') {
    content = await exportAsCSV(name);
    mimeType = 'text/csv';
    ext = 'csv';
  } else {
    content = await exportAsSQL(name);
    mimeType = 'application/sql';
    ext = 'sql';
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  chrome.downloads.download({ url, filename: `${safeFilename(name)}.${ext}`, saveAs: true });
}

function updateImportButton() {
  const hasFile = $('#import-file-picker').files && $('#import-file-picker').files.length > 0;
  const hasTarget = !!$('#import-db-target').value;
  $('#btn-import-db').disabled = !(hasFile && hasTarget);
}

async function createNewImportDb() {
  const name = prompt('Enter a name for the new database:');
  if (!name || !name.trim()) return;
  const trimmed = name.trim();
  try {
    await createCollection(trimmed);
    await refreshDbSelectors();
    $('#import-db-target').value = trimmed;
    updateImportButton();
  } catch (e) {
    alert(`Failed to create database: ${e.message}`);
  }
}

async function refreshImportSelector() {
  const collections = await listCollections();
  const sel = $('#import-db-target');
  const current = sel.value;
  sel.innerHTML = '<option value="">-- Select database --</option>' +
    collections.map(c =>
      `<option value="${esc(c.name)}">${esc(c.name)}${c.isDefault ? ' (default)' : ''}</option>`
    ).join('');
  if (current) sel.value = current;
}

async function importDb() {
  const target = $('#import-db-target').value;
  const fileInput = $('#import-file-picker');
  const msgEl = $('#import-db-msg');

  if (!target || !fileInput.files || !fileInput.files.length) return;

  const file = fileInput.files[0];
  if (file.size > 50 * 1024 * 1024) {
    msgEl.className = 'msg show error';
    msgEl.textContent = 'Import failed: file is larger than 50 MB.';
    return;
  }
  const text = await file.text();
  const isJson = file.name.toLowerCase().endsWith('.json');

  msgEl.className = 'msg show info';
  msgEl.textContent = 'Importing...';

  try {
    const collections = await listCollections();
    if (!collections.find(c => c.name === target)) {
      await createCollection(target);
    }

    const result = isJson
      ? await importFromJSON(target, text)
      : await importFromCSV(target, text);

    msgEl.className = 'msg show success';
    msgEl.textContent = `Imported ${result.imported} entries into "${target}"${result.skipped ? ` (${result.skipped} skipped)` : ''}.`;
    await refreshDbSelectors();
    refreshDbInfo();
  } catch (e) {
    msgEl.className = 'msg show error';
    msgEl.textContent = `Import failed: ${e.message}`;
  }
  setTimeout(() => msgEl.classList.remove('show'), 8000);
}

async function storeEntryInDb(entry) {
  if (!activeCollection) return;
  try {
    await upsertEntry(activeCollection, {
      member: entry.member,
      platform: entry.platform,
      username: entry.username,
      followers: entry.followers,
      lastPosted: entry.lastPosted,
      status: entry.status || entry.error,
      processStatus: entry.processStatus,
      checkedAt: entry.checkedAt,
    });
  } catch {}
}

// === Logins ===
async function checkLogins() {
  const badges = document.querySelectorAll('.status-item .status-badge');
  // Badges with an id show API configuration, not cookie-based login, so leave them alone.
  badges.forEach(b => {
    if (!b.id) {
      b.className = 'status-badge checking';
      b.textContent = 'Checking...';
    }
  });

  const statuses = await chrome.runtime.sendMessage({ action: 'checkLoginStatus' });

  for (const [platform, loggedIn] of Object.entries(statuses)) {
    const item = document.querySelector(`.status-item[data-platform="${platform}"] .status-badge`);
    if (item) {
      item.className = `status-badge ${loggedIn ? 'logged-in' : 'not-logged-in'}`;
      item.textContent = loggedIn ? 'Logged In' : 'Not Logged In';
    }
  }
}

// === File Handling ===
async function checkFile() {
  const fileInput = $('#input-file-picker');
  const msgEl = $('#file-validation-msg');
  const checkBtn = $('#btn-check-file');

  if (!fileInput.files || fileInput.files.length === 0) {
    msgEl.className = 'msg show error';
    msgEl.textContent = 'Please select a CSV file first.';
    return;
  }

  const file = fileInput.files[0];
  const text = await file.text();
  csvContent = text;

  const result = validateCSV(text);
  csvHeaders = result.headers;
  showCkChecks(result.rows);

  if (result.valid) {
    parsedEntries = result.rows;
    msgEl.className = 'msg show success';
    msgEl.textContent = `Valid CSV: ${result.rowCount} entries found. Headers: ${result.headers.join(', ')}`;
    checkBtn.textContent = 'OK';
    checkBtn.className = 'btn btn-success btn-sm';
    checkBtn.disabled = true;

    await checkResumeState();
  } else {
    msgEl.className = 'msg show error';
    msgEl.textContent = `Validation errors: ${result.errors.join('; ')}`;
    checkBtn.textContent = 'Check';
    checkBtn.className = 'btn btn-secondary btn-sm';
    hide($('#start-section'));
    hide($('#resume-section'));
  }
}

async function checkResumeState() {
  const resumeEnabled = $('#resume-enabled').checked;
  hide($('#resume-section'));

  if (!resumeEnabled) {
    await chrome.storage.local.remove('resumeState');
    show($('#start-section'));
    return;
  }

  const data = await chrome.storage.local.get('resumeState');
  const state = data.resumeState;

  if (state && state.entryCount === parsedEntries.length && state.inputFileName === $('#input-file-name').value) {
    const completedCount = Object.values(state.resultMap).filter(r => r.processStatus === 'ok').length;
    const skippedCount = Object.values(state.resultMap).filter(r => r.processStatus === 'skipped').length;
    const errorCount = Object.values(state.resultMap).filter(r => r.processStatus === 'error' || r.processStatus === 'not_obtained').length;
    const remaining = parsedEntries.length - completedCount;
    const ago = formatTimeAgo(state.timestamp);

    $('#resume-details').textContent =
      `${completedCount} of ${parsedEntries.length} entries completed${skippedCount ? `, ${skippedCount} skipped` : ''}${errorCount ? `, ${errorCount} errors` : ''}. ` +
      `${remaining} entries remaining. Last run: ${ago}.`;

    show($('#resume-section'));
    hide($('#start-section'));
  } else {
    show($('#start-section'));
  }
}

function formatTimeAgo(timestamp) {
  const diff = Date.now() - timestamp;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function formatETA(ms) {
  const totalMin = Math.ceil(ms / 60000);
  if (totalMin < 60) return `~${totalMin}m`;
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours < 24) return `~${hours}h ${mins}m`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return `~${days}d ${remHours}h`;
}

async function startFresh() {
  await chrome.storage.local.remove('resumeState');
  hide($('#resume-section'));
  show($('#start-section'));
}

function resetValidation() {
  const checkBtn = $('#btn-check-file');
  checkBtn.textContent = 'Check';
  checkBtn.className = 'btn btn-secondary btn-sm';
  checkBtn.disabled = false;
  hide($('#start-section'));
  hide($('#resume-section'));
  csvContent = null;
  parsedEntries = [];
  csvHeaders = [];
  $('#ck-check-msg').className = 'msg';
}

// === A file from Congress Knowledge ===
// Ticked: the output name gets -counts, Check also warns on what the export promises, and a
// collection named after the Congress is offered. Unticked: everything is as without the option.
function applyCkSource() {
  const ticked = $('#ck-source').checked;
  const inputName = $('#input-file-name').value;
  const out = $('#output-file-name');
  if (ticked) {
    if (outputNameBeforeCk === null) outputNameBeforeCk = out.value;
    out.value = outputNameFor(inputName);
  } else {
    if (outputNameBeforeCk !== null && out.value === outputNameFor(inputName)) out.value = outputNameBeforeCk;
    outputNameBeforeCk = null;
    $('#ck-check-msg').className = 'msg';
  }
  refreshCkCollectionOffer();
}

async function refreshCkCollectionOffer() {
  const offer = $('#ck-collection-offer');
  const name = $('#ck-source').checked ? collectionNameFor($('#input-file-name').value) : null;
  if (!name || activeCollection === name) {
    offer.classList.remove('show');
    return;
  }
  const exists = (await listCollections()).some(c => c.name === name);
  $('#ck-collection-text').textContent =
    `Recommended: keep this Congress's counts in their own collection, "${name}"${exists ? '' : ' (new)'}.`;
  offer.classList.add('show');
}

async function useCkCollection() {
  const name = collectionNameFor($('#input-file-name').value);
  if (!name) return;
  try {
    const exists = (await listCollections()).some(c => c.name === name);
    if (!exists) await createCollection(name);
    activeCollection = name;
    await saveSetting('defaultCollection', name);
    await refreshDbSelectors();
    $('#db-select').value = name;
    refreshCkCollectionOffer();
  } catch (e) {
    alert(`Failed to use the collection: ${e.message}`);
  }
}

function showCkChecks(rows = parsedEntries) {
  const msgEl = $('#ck-check-msg');
  if (!$('#ck-source').checked) {
    msgEl.className = 'msg';
    return;
  }
  const warnings = checkCkRows(csvHeaders, rows);
  msgEl.replaceChildren();
  if (warnings.length === 0) {
    msgEl.className = 'msg show success';
    msgEl.textContent = 'Fits a Congress Knowledge export: Member, Platform, Username, every platform one Social Counts reads, and every Member cell in the Capitol Hill form or plain text.';
    return;
  }
  const MAX = 25;
  msgEl.className = 'msg show warning';
  msgEl.append(`Congress Knowledge export: ${warnings.length} warning${warnings.length === 1 ? '' : 's'}. The run can still start. Rows are counted as in a spreadsheet, the heading being row 1.`);
  const list = document.createElement('ul');
  for (const w of warnings.slice(0, MAX)) {
    const li = document.createElement('li');
    li.textContent = w;
    list.appendChild(li);
  }
  if (warnings.length > MAX) {
    const li = document.createElement('li');
    li.textContent = `and ${warnings.length - MAX} more.`;
    list.appendChild(li);
  }
  msgEl.appendChild(list);
}

async function saveInputDefault() {
  const name = $('#input-file-name').value.trim();
  if (name) {
    await saveSetting('defaultInputFileName', name);
    showTempMsg('Input default saved.', 'success');
  }
}

function updateThrottleVisibility() {
  const settings = $('#throttle-settings');
  settings.style.display = $('#throttle-enabled').checked ? '' : 'none';
}

function updateLogVisibility() {
  const settings = $('#log-settings');
  settings.style.display = $('#log-enabled').checked ? '' : 'none';
}

async function handleLogToggle() {
  logEnabled = $('#log-enabled').checked;
  await saveSetting('logEnabled', logEnabled);
  updateLogVisibility();
}

async function saveLogDefault() {
  const name = $('#log-file-name').value.trim();
  if (name) {
    await saveSetting('logFileName', name);
    showTempMsg('Log filename default saved.', 'success');
  }
}

async function saveThrottleSettings() {
  const enabled = $('#throttle-enabled').checked;
  const platformDelays = {};
  for (const key of PLATFORM_DELAY_KEYS) {
    const el = $(`#delay-${key}`);
    if (el) platformDelays[key] = parseInt(el.value, 10) || 1;
  }

  await saveSettings({
    throttleEnabled: enabled,
    platformDelays,
  });

  showTempMsg('Rate limiting settings saved.', 'success');
}

async function saveOutputDefault() {
  const name = $('#output-file-name').value.trim();
  if (name) {
    await saveSetting('defaultOutputFileName', name);
    showTempMsg('Output default saved.', 'success');
  }
}

async function handleResumeToggle() {
  const enabled = $('#resume-enabled').checked;
  await saveSetting('resumeEnabled', enabled);
  if (!enabled) {
    await chrome.storage.local.remove('resumeState');
    hide($('#resume-section'));
    if (parsedEntries.length > 0) show($('#start-section'));
  } else if (parsedEntries.length > 0) {
    await checkResumeState();
  }
}

function showTempMsg(text, type) {
  const msgEl = $('#file-validation-msg');
  msgEl.className = `msg show ${type}`;
  msgEl.textContent = text;
  setTimeout(() => msgEl.classList.remove('show'), 2500);
}

// === Processing ===
async function startProcessing(resume) {
  if (parsedEntries.length === 0) return;

  hide($('#start-section'));
  hide($('#resume-section'));
  show($('#progress-section'));
  hide($('#results-section'));

  const logEl = $('#progress-log');
  logEl.replaceChildren();

  startTime = Date.now();
  logFileBuffer = [];
  resultMap = {};
  resumeSkipIndices = [];
  isResuming = resume;
  logEnabled = $('#log-enabled').checked;

  if (resume) {
    const data = await chrome.storage.local.get('resumeState');
    const state = data.resumeState;
    if (state && state.resultMap) {
      if (state.inputSource === 'ck' && !$('#ck-source').checked) {
        $('#ck-source').checked = true;
        applyCkSource();
      }
      resultMap = state.resultMap;
      resumeSkipIndices = Object.keys(resultMap)
        .filter(i => resultMap[i].processStatus === 'ok')
        .map(Number);
      const skipped = resumeSkipIndices.length;
      addLog(`Resuming: ${skipped} entries already completed, ${parsedEntries.length - skipped} remaining...`);
    }
  } else {
    addLog(`Starting: ${parsedEntries.length} entries to process...`);
  }
  runSource = $('#ck-source').checked ? { ck: true, fileName: $('#input-file-name').value } : null;
  if (runSource) addLog(`Source: Congress Knowledge export (${runSource.fileName})`, 'notice');

  processingResults = buildFullResults();

  show($('#partial-download-row'));
  show($('#btn-stop'));
  if (logEnabled) show($('#btn-download-log'));
  const partialBtn = $('#btn-download-partial');
  const toProcess = parsedEntries.length - resumeSkipIndices.length;
  partialBtn.textContent = `Download Partial (0/${toProcess})`;

  const settings = await getSettings();
  const platformDelays = {};
  for (const key of PLATFORM_DELAY_KEYS) {
    const el = $(`#delay-${key}`);
    if (el) platformDelays[key] = parseInt(el.value, 10) || 1;
  }
  settings.platformDelays = platformDelays;

  const response = await chrome.runtime.sendMessage({
    action: 'processEntries',
    entries: parsedEntries,
    settings,
    skipIndices: resumeSkipIndices,
    inputFileName: $('#input-file-name').value,
    inputSource: runSource ? 'ck' : '',
    previousResultMap: resultMap,
    logEnabled,
  });

  hide($('#btn-stop'));
  hide($('#partial-download-row'));

  if (response.error) {
    addLog(`Processing error: ${response.error}`, 'error');
  }

  const { results: newResults, stopped, rateLimitedPlatforms, logBuffer, platformTimings, summary } = response;

  lastRunSummary = summary || null;
  lastPlatformTimings = platformTimings || null;

  if (logBuffer && logBuffer.length > 0) {
    const existing = new Set(logFileBuffer);
    logFileBuffer.push(...logBuffer.filter(l => !existing.has(l)));
  }

  for (const r of newResults) {
    if (r._index != null) resultMap[r._index] = r;
  }
  processingResults = buildFullResults();

  // Compute per-platform stats from results
  if (lastPlatformTimings) {
    for (const r of processingResults) {
      const p = r.platform?.toLowerCase().trim();
      const pk = (p === 'twitter' ? 'x' : p) || 'unknown';
      if (!lastPlatformTimings[pk]) {
        lastPlatformTimings[pk] = { count: 0, totalMs: 0, errors: 0, ok: 0, notObtained: 0, skipped: 0 };
      }
      if (r.processStatus === 'ok') lastPlatformTimings[pk].ok++;
      else if (r.processStatus === 'error') lastPlatformTimings[pk].errors++;
      else if (r.processStatus === 'not_obtained') lastPlatformTimings[pk].notObtained++;
      else if (r.processStatus === 'skipped') lastPlatformTimings[pk].skipped++;
    }
  }

  // Save run to database
  if (activeCollection && summary) {
    try {
      await saveRun({
        collectionName: activeCollection,
        startedAt: new Date(startTime).toISOString(),
        completedAt: new Date().toISOString(),
        inputFile: $('#input-file-name').value,
        totalEntries: parsedEntries.length,
        ...summary,
        platformTimings: lastPlatformTimings,
      });
    } catch {}
  }

  if (stopped) {
    const resumeEnabled = $('#resume-enabled').checked;
    if (resumeEnabled) {
      const save = confirm('Processing stopped. Save progress so you can resume later?');
      if (save) {
        saveResumeState();
        addLog('Progress saved. You can resume later.');
      } else {
        await chrome.storage.local.remove('resumeState');
        addLog('Progress not saved.');
      }
    } else {
      addLog('Processing stopped.');
    }
  } else {
    await chrome.storage.local.remove(['resumeState', 'partialResults', 'partialProgress']);
    if (rateLimitedPlatforms && rateLimitedPlatforms.length > 0) {
      addLog(`Note: ${rateLimitedPlatforms.join(', ')} hit rate limits. Skipped entries can be retried via resume.`, 'warning');
      if ($('#resume-enabled').checked) {
        saveResumeState();
      }
    }
  }

  if (logEnabled && logFileBuffer.length > 0) {
    show($('#btn-download-log'));
    autoDownloadLog();
  }

  showResults(processingResults);
}

function buildFullResults() {
  return parsedEntries.map((entry, i) => {
    if (resultMap[i]) return resultMap[i];
    return {
      member: entry.member,
      platform: entry.platform,
      username: entry.username,
      processStatus: 'pending',
    };
  }).filter(r => r.processStatus !== 'pending');
}

async function stopProcessing() {
  const btn = $('#btn-stop');
  btn.disabled = true;
  btn.textContent = 'Stopping...';
  await chrome.runtime.sendMessage({ action: 'stopProcessing' });
}

function updateProgress(current, total, entry) {
  const pct = Math.round((current / total) * 100);
  $('#progress-count').textContent = `${current} / ${total}`;
  $('#progress-percent').textContent = `${pct}%`;
  $('#progress-bar').style.width = `${pct}%`;

  const elapsed = Date.now() - startTime;
  const avgTime = elapsed / current;
  const remaining = avgTime * (total - current);
  $('#progress-eta').textContent = current < total ? `ETA: ${formatETA(remaining)}` : 'Done';

  let logType = 'success';
  let detail = `Followers: ${entry.followers || 'N/A'}`;

  if (entry.processStatus === 'skipped') {
    logType = 'skipped';
    detail = 'Skipped (rate limited)';
  } else if (entry.processStatus === 'error') {
    logType = 'error';
    detail = entry.error || 'Error';
  } else if (entry.processStatus === 'not_obtained') {
    logType = 'warning';
    detail = 'No data obtained';
  }

  addLog(`[${current}/${total}] ${entry.member} (${entry.platform}): ${detail}`, logType);
}

function autoSaveResults(current, total) {
  chrome.storage.local.set({ partialResults: processingResults, partialProgress: { current, total } });
  const btn = $('#btn-download-partial');
  if (btn) btn.textContent = `Download Partial (${current}/${total})`;

  if ($('#resume-enabled').checked) {
    saveResumeState();
  }
}

function saveResumeState() {
  chrome.storage.local.set({
    resumeState: {
      inputFileName: $('#input-file-name').value,
      inputSource: $('#ck-source').checked ? 'ck' : '',
      entryCount: parsedEntries.length,
      entries: parsedEntries,
      resultMap: { ...resultMap },
      timestamp: Date.now(),
    },
  });
}

function addLog(text, type = '') {
  const logEl = $('#progress-log');
  const div = document.createElement('div');
  div.className = `log-entry ${type}`;

  const icon = STATUS_ICONS[type];
  if (icon) {
    const span = document.createElement('span');
    span.className = 'status-icon';
    span.textContent = icon;
    div.appendChild(span);
    div.appendChild(document.createTextNode(text));
  } else {
    div.textContent = text;
  }

  logEl.appendChild(div);
  logEl.scrollTop = logEl.scrollHeight;
}

function downloadLog() {
  if (logFileBuffer.length === 0) return;
  const text = logFileBuffer.join('\n');
  const blob = new Blob([text], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const filename = $('#log-file-name').value.trim() || 'social-counts-log.txt';
  chrome.downloads.download({ url, filename, saveAs: true });
}

function autoDownloadLog() {
  if (logFileBuffer.length === 0) return;
  const text = logFileBuffer.join('\n');
  const blob = new Blob([text], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const filename = $('#log-file-name').value.trim() || 'social-counts-log.txt';
  chrome.downloads.download({ url, filename, saveAs: true });
}

// === Results Display ===
function showResults(results) {
  show($('#results-section'));

  const headers = ['Member', 'Platform', 'Username', 'Followers', 'Last Updated', 'Status', 'Process Status', 'Checked At'];
  const container = $('#results-table-container');

  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const headerRow = document.createElement('tr');
  headers.forEach(h => {
    const th = document.createElement('th');
    th.textContent = h;
    headerRow.appendChild(th);
  });
  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  for (const r of results) {
    const tr = document.createElement('tr');
    const followersNum = Number(r.followers);
    const cells = [
      r.member, r.platform, r.username,
      r.followers && Number.isFinite(followersNum) ? followersNum.toLocaleString() : (r.followers || 'N/A'),
      r.lastPosted || 'N/A',
      r.status || r.error || 'N/A',
      r.processStatus || 'N/A',
      r.checkedAt ? new Date(r.checkedAt).toLocaleString() : 'N/A',
    ];
    cells.forEach((val, idx) => {
      const td = document.createElement('td');
      td.textContent = val;
      if (idx === 2) td.className = 'wrap-any';
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  container.replaceChildren(table);
}

function downloadResults() {
  if (processingResults.length === 0) return;

  const outputHeaders = ['Member', 'Platform', 'Username', 'Followers', 'Last Updated', 'Status', 'Process Status', 'Checked At'];
  const rows = processingResults.map(r => ({
    'Member': r.member,
    'Platform': r.platform,
    'Username': r.username,
    'Followers': r.followers || 'N/A',
    'Last Updated': r.lastPosted || 'N/A',
    'Status': r.status || r.error || 'N/A',
    'Process Status': r.processStatus || 'N/A',
    'Checked At': r.checkedAt || '',
  }));

  const csv = toCSV(outputHeaders, rows);
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const filename = $('#output-file-name').value.trim() || 'social-counts-output.csv';

  chrome.downloads.download({
    url,
    filename,
    saveAs: true,
  });
}

function restart() {
  hide($('#progress-section'));
  hide($('#results-section'));
  hide($('#start-section'));
  hide($('#resume-section'));
  hide($('#btn-download-log'));
  resetValidation();
  $('#input-file-picker').value = '';
  processingResults = [];
  csvContent = null;
  parsedEntries = [];
  resultMap = {};
  isResuming = false;
  resumeSkipIndices = [];
  logFileBuffer = [];
}

// === Report ===
function refreshReport() {
  if (!lastRunSummary && processingResults.length === 0) {
    hide($('#report-summary'));
    hide($('#report-issues-section'));
    $('#report-hint').textContent = 'Process entries or select a database with run history to see a report.';
    return;
  }

  const results = processingResults;
  const ok = results.filter(r => r.processStatus === 'ok').length;
  const errors = results.filter(r => r.processStatus === 'error').length;
  const skipped = results.filter(r => r.processStatus === 'skipped').length;
  const na = results.filter(r => r.processStatus === 'not_obtained').length;

  $('#report-ok').textContent = ok;
  $('#report-errors').textContent = errors;
  $('#report-skipped').textContent = skipped;
  $('#report-na').textContent = na;

  let meta = runSource ? `Source: Congress Knowledge export (${runSource.fileName}) | ` : '';
  meta += `Total processed: ${results.length}`;
  if (lastRunSummary) {
    const mins = Math.floor(lastRunSummary.elapsedMs / 60000);
    const secs = Math.round((lastRunSummary.elapsedMs % 60000) / 1000);
    meta += ` | Elapsed: ${mins}m ${secs}s`;
  }
  meta += ` | Success rate: ${results.length > 0 ? Math.round((ok / results.length) * 100) : 0}%`;
  $('#report-meta').textContent = meta;

  show($('#report-summary'));
  $('#report-hint').textContent = '';

  const issues = results.filter(r => r.processStatus !== 'ok');
  if (issues.length > 0) {
    show($('#report-issues-section'));
    renderIssuesTable(issues);
  } else {
    hide($('#report-issues-section'));
  }
}

function renderIssuesTable(issues) {
  const container = $('#report-issues-table');
  const table = document.createElement('table');
  const headers = ['Member', 'Platform', 'Username', 'Status', 'Issue'];

  const thead = document.createElement('thead');
  const tr = document.createElement('tr');
  headers.forEach(h => {
    const th = document.createElement('th');
    th.textContent = h;
    tr.appendChild(th);
  });
  thead.appendChild(tr);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  for (const r of issues) {
    const row = document.createElement('tr');
    [r.member, r.platform, r.username, r.processStatus, r.status || r.error || 'N/A'].forEach((v, idx) => {
      const td = document.createElement('td');
      td.textContent = v || '';
      if (idx === 2) td.className = 'wrap-any';
      row.appendChild(td);
    });
    tbody.appendChild(row);
  }
  table.appendChild(tbody);
  container.replaceChildren(table);
}

function downloadIssuesCsv() {
  const issues = processingResults.filter(r => r.processStatus !== 'ok');
  if (issues.length === 0) return;

  const headers = ['Member', 'Platform', 'Username'];
  const rows = issues.map(r => ({
    'Member': r.member,
    'Platform': r.platform,
    'Username': r.username,
  }));

  const csv = toCSV(headers, rows);
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  chrome.downloads.download({ url, filename: 'issues-rerun.csv', saveAs: true });
}

// === Statistics ===
function refreshStatistics() {
  if (!lastPlatformTimings || processingResults.length === 0) {
    $('#stats-hint').textContent = 'Process entries to generate statistics.';
    $('#stats-platform-table').replaceChildren();
    hide($('#stats-save-row'));
    hide($('#stats-top10-section'));
    return;
  }

  $('#stats-hint').textContent = '';
  renderPlatformStats();
  populateTop10Platforms();
  renderTop10();
  show($('#stats-save-row'));
  show($('#stats-top10-section'));
}

function renderPlatformStats() {
  const container = $('#stats-platform-table');
  const table = document.createElement('table');
  const headers = ['Platform', '# Items', 'Time', '# Processed', '# OK', '# Error', '# Not Obtained', '# Skipped', '% Success', '% Errors'];

  const thead = document.createElement('thead');
  const tr = document.createElement('tr');
  headers.forEach(h => {
    const th = document.createElement('th');
    th.textContent = h;
    tr.appendChild(th);
  });
  thead.appendChild(tr);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  const platforms = Object.keys(lastPlatformTimings).sort();

  let totalItems = 0, totalOk = 0, totalErr = 0, totalNa = 0, totalSkip = 0, totalMs = 0;

  for (const p of platforms) {
    const t = lastPlatformTimings[p];
    const total = t.ok + t.errors + t.notObtained + t.skipped;
    const pctOk = total > 0 ? Math.round((t.ok / total) * 100) : 0;
    const pctErr = total > 0 ? Math.round((t.errors / total) * 100) : 0;
    const timeStr = formatMs(t.totalMs);

    totalItems += total;
    totalOk += t.ok;
    totalErr += t.errors;
    totalNa += t.notObtained;
    totalSkip += t.skipped;
    totalMs += t.totalMs;

    const row = document.createElement('tr');
    [p, total, timeStr, t.count, t.ok, t.errors, t.notObtained, t.skipped, `${pctOk}%`, `${pctErr}%`].forEach((v, idx) => {
      const td = document.createElement('td');
      td.textContent = v;
      if (idx > 0) td.className = 'num';
      row.appendChild(td);
    });
    tbody.appendChild(row);
  }

  const totalRow = document.createElement('tr');
  totalRow.style.fontWeight = '600';
  const totalPctOk = totalItems > 0 ? Math.round((totalOk / totalItems) * 100) : 0;
  const totalPctErr = totalItems > 0 ? Math.round((totalErr / totalItems) * 100) : 0;
  ['TOTAL', totalItems, formatMs(totalMs), totalItems, totalOk, totalErr, totalNa, totalSkip, `${totalPctOk}%`, `${totalPctErr}%`].forEach((v, idx) => {
    const td = document.createElement('td');
    td.textContent = v;
    if (idx > 0) td.className = 'num';
    totalRow.appendChild(td);
  });
  tbody.appendChild(totalRow);

  table.appendChild(tbody);
  container.replaceChildren(table);
}

function formatMs(ms) {
  if (ms < 1000) return `${ms}ms`;
  const secs = Math.round(ms / 1000);
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  const remSecs = secs % 60;
  return `${mins}m ${remSecs}s`;
}

function populateTop10Platforms() {
  const sel = $('#top10-platform');
  const platforms = Object.keys(lastPlatformTimings || {}).sort();
  sel.innerHTML = '<option value="all">All Platforms</option>' +
    platforms.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join('');
}

function parseChamber(member) {
  if (!member) return 'other';
  const m = member.trim();
  if (m.startsWith('Sen.') || m.startsWith('Senator ')) return 'sen';
  if (m.startsWith('Rep.') || m.startsWith('Representative ')) return 'rep';
  return 'other';
}

function renderTop10() {
  const platform = $('#top10-platform').value;
  const chamber = $('#top10-chamber').value;

  let filtered = processingResults.filter(r => r.processStatus === 'ok');
  if (platform !== 'all') {
    filtered = filtered.filter(r => {
      const p = r.platform?.toLowerCase().trim();
      return p === platform || (platform === 'x' && p === 'twitter');
    });
  }
  if (chamber !== 'all') {
    filtered = filtered.filter(r => parseChamber(r.member) === chamber);
  }

  // Top 10 by follower count
  const withFollowers = filtered
    .filter(r => r.followers && r.followers !== 'N/A' && !isNaN(Number(r.followers)))
    .sort((a, b) => Number(b.followers) - Number(a.followers))
    .slice(0, 10);

  renderRankTable($('#top10-counts-table'), ['Rank', 'Member', 'Platform', 'Username', 'Followers'], withFollowers.map((r, i) => [
    i + 1, r.member, r.platform, r.username, Number(r.followers).toLocaleString(),
  ]));

  // Top 10 by % increase (requires database entries with firstFollowers)
  renderGrowthTop10(filtered);
}

async function renderGrowthTop10(filtered) {
  const container = $('#top10-growth-table');
  if (!activeCollection) {
    container.innerHTML = '<p class="hint">Select a database to see growth data.</p>';
    return;
  }

  const growthData = [];
  for (const r of filtered) {
    if (!r.followers || r.followers === 'N/A' || isNaN(Number(r.followers))) continue;
    try {
      const dbEntry = await getEntry(activeCollection, r.platform, r.username);
      if (dbEntry && dbEntry.firstFollowers && dbEntry.firstFollowers !== 'N/A' && !isNaN(Number(dbEntry.firstFollowers))) {
        const first = Number(dbEntry.firstFollowers);
        const current = Number(r.followers);
        if (first > 0) {
          const pctChange = ((current - first) / first) * 100;
          growthData.push({ ...r, firstFollowers: first, pctChange });
        }
      }
    } catch {}
  }

  const top = growthData.sort((a, b) => b.pctChange - a.pctChange).slice(0, 10);

  if (top.length === 0) {
    container.innerHTML = '<p class="hint">No growth data available yet. Run processing more than once to track changes.</p>';
    return;
  }

  renderRankTable(container, ['Rank', 'Member', 'Platform', 'Followers', 'First', '% Change'], top.map((r, i) => [
    i + 1, r.member, r.platform, Number(r.followers).toLocaleString(), r.firstFollowers.toLocaleString(), `${r.pctChange >= 0 ? '+' : ''}${r.pctChange.toFixed(1)}%`,
  ]));
}

function renderRankTable(container, headers, rows) {
  if (rows.length === 0) {
    container.innerHTML = '<p class="hint">No data available for the selected filters.</p>';
    return;
  }

  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const headerRow = document.createElement('tr');
  headers.forEach(h => {
    const th = document.createElement('th');
    th.textContent = h;
    headerRow.appendChild(th);
  });
  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  for (const row of rows) {
    const tr = document.createElement('tr');
    row.forEach((v, idx) => {
      const td = document.createElement('td');
      td.textContent = v;
      if (idx === 0 || idx >= headers.length - 1) td.className = 'num';
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  container.replaceChildren(table);
}

function saveStatisticsReport() {
  if (!lastPlatformTimings) return;

  const lines = ['Social Counts - Statistics Report', `Generated: ${new Date().toLocaleString()}`, ''];

  lines.push('=== Platform Statistics ===');
  const platforms = Object.keys(lastPlatformTimings).sort();
  lines.push(['Platform', 'Items', 'OK', 'Errors', 'Not Obtained', 'Skipped', '% Success'].join('\t'));
  for (const p of platforms) {
    const t = lastPlatformTimings[p];
    const total = t.ok + t.errors + t.notObtained + t.skipped;
    const pct = total > 0 ? Math.round((t.ok / total) * 100) : 0;
    lines.push([p, total, t.ok, t.errors, t.notObtained, t.skipped, `${pct}%`].join('\t'));
  }

  lines.push('');
  lines.push('=== Top 10 Highest Follower Counts ===');
  const top = processingResults
    .filter(r => r.processStatus === 'ok' && r.followers && r.followers !== 'N/A' && !isNaN(Number(r.followers)))
    .sort((a, b) => Number(b.followers) - Number(a.followers))
    .slice(0, 10);
  lines.push(['Rank', 'Member', 'Platform', 'Username', 'Followers'].join('\t'));
  top.forEach((r, i) => lines.push([i + 1, r.member, r.platform, r.username, r.followers].join('\t')));

  const text = lines.join('\n');
  const blob = new Blob([text], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  chrome.downloads.download({ url, filename: 'statistics-report.txt', saveAs: true });
}

// === Utilities ===
function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeFilename(name) {
  return String(name).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/^\.+/, '_').slice(0, 120) || 'export';
}
