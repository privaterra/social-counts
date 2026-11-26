import { parseCSV, validateCSV, toCSV } from '../lib/csv.js';
import { getSettings, saveSetting } from '../lib/storage.js';

let csvContent = null;
let parsedEntries = [];
let processingResults = [];
let startTime = null;

const $ = (sel) => document.querySelector(sel);
const show = (el) => { el.style.display = ''; };
const hide = (el) => { el.style.display = 'none'; };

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
  $('#throttle-scrape').value = settings.throttleDelayScrape ?? 5;
  $('#throttle-api').value = settings.throttleDelayApi ?? 1;
  updateThrottleVisibility();

  if (settings.blueskyHandle) {
    updateBlueskyStatus(true);
  } else {
    updateBlueskyStatus(false);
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
  $('#btn-start').addEventListener('click', startProcessing);
  $('#btn-download').addEventListener('click', downloadResults);
  $('#btn-restart').addEventListener('click', restart);

  $('#throttle-enabled').addEventListener('change', updateThrottleVisibility);
  $('#btn-save-throttle').addEventListener('click', saveThrottleSettings);
  $('#btn-download-partial').addEventListener('click', downloadResults);

  $('#input-file-picker').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
      $('#input-file-name').value = file.name;
      resetValidation();
    }
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (message.action === 'progressUpdate') {
      updateProgress(message.current, message.total, message.entry);
      if (message.resultsSoFar) {
        processingResults = message.resultsSoFar;
        autoSaveResults(message.resultsSoFar, message.current, message.total);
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
    show($('#start-section'));
  } else {
    msgEl.className = 'msg show error';
    msgEl.textContent = `Validation errors: ${result.errors.join('; ')}`;
    checkBtn.textContent = 'Check';
    checkBtn.className = 'btn btn-secondary btn-sm';
    hide($('#start-section'));
  }
}

function resetValidation() {
  const checkBtn = $('#btn-check-file');
  checkBtn.textContent = 'Check';
  checkBtn.className = 'btn btn-secondary btn-sm';
  checkBtn.disabled = false;
  hide($('#start-section'));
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

async function saveThrottleSettings() {
  const enabled = $('#throttle-enabled').checked;
  const scrapeDelay = parseInt($('#throttle-scrape').value, 10) || 5;
  const apiDelay = parseInt($('#throttle-api').value, 10) || 1;

  await saveSetting('throttleEnabled', enabled);
  await saveSetting('throttleDelayScrape', scrapeDelay);
  await saveSetting('throttleDelayApi', apiDelay);

  showTempMsg('Throttle settings saved.', 'success');
}

async function saveOutputDefault() {
  const name = $('#output-file-name').value.trim();
  if (name) {
    await saveSetting('defaultOutputFileName', name);
    showTempMsg('Output default saved.', 'success');
  }
}

function showTempMsg(text, type) {
  const msgEl = $('#file-validation-msg');
  msgEl.className = `msg show ${type}`;
  msgEl.textContent = text;
  setTimeout(() => msgEl.classList.remove('show'), 2500);
}

async function startProcessing() {
  if (parsedEntries.length === 0) return;

  hide($('#start-section'));
  show($('#progress-section'));
  hide($('#results-section'));

  const logEl = $('#progress-log');
  logEl.replaceChildren();

  startTime = Date.now();
  processingResults = [];

  addLog(`Starting: ${parsedEntries.length} entries to process...`);

  show($('#partial-download-row'));
  const partialBtn = $('#btn-download-partial');
  partialBtn.textContent = `Download Partial (0/${parsedEntries.length})`;

  const settings = await getSettings();
  const results = await chrome.runtime.sendMessage({
    action: 'processEntries',
    entries: parsedEntries,
    settings,
  });

  hide($('#partial-download-row'));
  chrome.storage.local.remove(['partialResults', 'partialProgress']);
  processingResults = results;
  showResults(results);
}

function updateProgress(current, total, entry) {
  const pct = Math.round((current / total) * 100);
  $('#progress-count').textContent = `${current} / ${total}`;
  $('#progress-percent').textContent = `${pct}%`;
  $('#progress-bar').style.width = `${pct}%`;

  const elapsed = Date.now() - startTime;
  const avgTime = elapsed / current;
  const remaining = avgTime * (total - current);
  const etaMin = Math.ceil(remaining / 60000);
  $('#progress-eta').textContent = current < total ? `ETA: ~${etaMin}m` : 'Done';

  const status = entry.error ? 'error' : 'success';
  const detail = entry.error || `Followers: ${entry.followers || 'N/A'}`;
  addLog(`[${current}/${total}] ${entry.member} (${entry.platform}): ${detail}`, status);
}

function autoSaveResults(results, current, total) {
  chrome.storage.local.set({ partialResults: results, partialProgress: { current, total } });
  const btn = $('#btn-download-partial');
  if (btn) btn.textContent = `Download Partial (${current}/${total})`;
}

function addLog(text, type = '') {
  const logEl = $('#progress-log');
  const div = document.createElement('div');
  div.className = `log-entry ${type}`;
  div.textContent = text;
  logEl.appendChild(div);
  logEl.scrollTop = logEl.scrollHeight;
}

function showResults(results) {
  show($('#results-section'));

  const headers = ['Member', 'Platform', 'Username', 'Followers', 'Last Updated', 'Status', 'Checked At'];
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

  const outputHeaders = ['Member', 'Platform', 'Username', 'Followers', 'Last Updated', 'Status', 'Checked At'];
  const rows = processingResults.map(r => ({
    'Member': r.member,
    'Platform': r.platform,
    'Username': r.username,
    'Followers': r.followers || 'N/A',
    'Last Updated': r.lastPosted || 'N/A',
    'Status': r.status || r.error || 'N/A',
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
  resetValidation();
  $('#input-file-picker').value = '';
  processingResults = [];
  csvContent = null;
  parsedEntries = [];
}
