import { parseCSV, validateCSV, toCSV } from '../lib/csv.js';
import { getSettings, saveSetting, saveSettings } from '../lib/storage.js';

let csvContent = null;
let parsedEntries = [];
let processingResults = [];
let startTime = null;
let resultMap = {};
let isResuming = false;
let resumeSkipIndices = [];
let logFileBuffer = [];
let logEnabled = false;

const $ = (sel) => document.querySelector(sel);
const show = (el) => { el.style.display = ''; };
const hide = (el) => { el.style.display = 'none'; };

const PLATFORM_DELAY_KEYS = [
  'x', 'instagram', 'facebook', 'youtube', 'linkedin',
  'bluesky', 'wikipedia', 'website',
];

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
  $('#bsky-handle').value = settings.blueskyHandle;
  $('#bsky-password').value = settings.blueskyAppPassword;

  $('#throttle-enabled').checked = settings.throttleEnabled !== false;
  const delays = settings.platformDelays || {};
  for (const key of PLATFORM_DELAY_KEYS) {
    const el = $(`#delay-${key}`);
    if (el) el.value = delays[key] ?? (key === 'bluesky' || key === 'wikipedia' || key === 'website' ? 1 : 5);
  }
  updateThrottleVisibility();

  $('#resume-enabled').checked = settings.resumeEnabled !== false;

  $('#log-enabled').checked = settings.logEnabled === true;
  $('#log-file-name').value = settings.logFileName || 'social-counts-log.txt';
  logEnabled = settings.logEnabled === true;
  updateLogVisibility();

  if (settings.blueskyHandle) {
    updateBlueskyStatus(true);
  } else {
    updateBlueskyStatus(false);
  }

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

  $('#btn-refresh-login').addEventListener('click', checkLogins);
  $('#btn-save-bsky').addEventListener('click', saveBlueskyCredentials);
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
    }
  });

  chrome.runtime.onMessage.addListener((message) => {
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
      }
    }
  });
}

async function checkLogins() {
  const badges = document.querySelectorAll('.status-item .status-badge');
  badges.forEach(b => {
    if (b.id !== 'bluesky-api-status') {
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

function updateBlueskyStatus(hasCredentials) {
  const badge = $('#bluesky-api-status');
  if (hasCredentials) {
    badge.className = 'status-badge logged-in';
    badge.textContent = 'API Configured';
  } else {
    badge.className = 'status-badge not-logged-in';
    badge.textContent = 'Not Configured';
  }
}

async function saveBlueskyCredentials() {
  const handle = $('#bsky-handle').value.trim();
  const password = $('#bsky-password').value.trim();
  const msgEl = $('#bluesky-status-msg');

  await saveSetting('blueskyHandle', handle);
  await saveSetting('blueskyAppPassword', password);

  updateBlueskyStatus(!!handle);

  msgEl.className = 'msg show success';
  msgEl.textContent = handle ? 'Bluesky credentials saved.' : 'Bluesky credentials cleared.';
  setTimeout(() => msgEl.classList.remove('show'), 3000);
}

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
    previousResultMap: resultMap,
    logEnabled,
  });

  hide($('#btn-stop'));
  hide($('#partial-download-row'));

  const { results: newResults, stopped, rateLimitedPlatforms, logBuffer } = response;

  if (logBuffer && logBuffer.length > 0) {
    const existing = new Set(logFileBuffer);
    logFileBuffer.push(...logBuffer.filter(l => !existing.has(l)));
  }

  for (const r of newResults) {
    if (r._index != null) resultMap[r._index] = r;
  }
  processingResults = buildFullResults();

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
    const cells = [
      r.member, r.platform, r.username,
      r.followers || 'N/A',
      r.lastPosted || 'N/A',
      r.status || r.error || 'N/A',
      r.processStatus || 'N/A',
      r.checkedAt ? new Date(r.checkedAt).toLocaleString() : 'N/A',
    ];
    cells.forEach(val => {
      const td = document.createElement('td');
      td.textContent = val;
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
