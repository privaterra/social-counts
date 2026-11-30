const $ = (sel) => document.querySelector(sel);

function formatTimeAgo(ts) {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

async function init() {
  const status = await chrome.runtime.sendMessage({ action: 'getProcessingStatus' });
  updateUI(status);

  chrome.runtime.onMessage.addListener((message, sender) => {
    if (sender.id !== chrome.runtime.id || sender.tab) return;
    if (message.action === 'progressUpdate' && !message.isNotice) {
      showState('processing');
      const pct = Math.round((message.current / message.total) * 100);
      $('#popup-count').textContent = `${message.current} / ${message.total} (${pct}%)`;
      $('#popup-bar').style.width = `${pct}%`;
      if (message.current < message.total) {
        const elapsed = Date.now() - (window._popupStart || Date.now());
        const avg = elapsed / message.current;
        const rem = avg * (message.total - message.current);
        $('#popup-eta').textContent = formatETA(rem);
      } else {
        $('#popup-eta').textContent = 'Done';
      }
    }
  });

  $('#btn-stop').addEventListener('click', handleStop);
  $('#btn-save').addEventListener('click', handleSave);
  $('#btn-save-resume').addEventListener('click', handleSave);
  $('#btn-resume').addEventListener('click', handleResume);
  $('#link-dashboard').addEventListener('click', (e) => {
    e.preventDefault();
    openDashboard();
  });

  window._popupStart = Date.now();
}

function formatETA(ms) {
  const totalMin = Math.ceil(ms / 60000);
  if (totalMin < 60) return `~${totalMin}m`;
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours < 24) return `~${hours}h ${mins}m`;
  const days = Math.floor(hours / 24);
  return `~${days}d ${hours % 24}h`;
}

function updateUI(status) {
  if (status.active) {
    showState('processing');
    if (status.total > 0) {
      const pct = Math.round((status.current / status.total) * 100);
      $('#popup-count').textContent = `${status.current} / ${status.total} (${pct}%)`;
      $('#popup-bar').style.width = `${pct}%`;
    }
    $('#popup-eta').textContent = 'Processing...';
  } else if (status.hasResumeData && status.resumeInfo) {
    showState('resume');
    const info = status.resumeInfo;
    const remaining = info.total - info.completed;
    const ago = formatTimeAgo(info.timestamp);
    $('#resume-info').textContent =
      `${info.completed}/${info.total} completed, ${remaining} remaining. Last run: ${ago}.`;
  } else {
    showState('idle');
  }
}

function showState(name) {
  for (const s of ['processing', 'resume', 'idle']) {
    $(`#state-${s}`).style.display = s === name ? '' : 'none';
  }
}

async function handleStop() {
  $('#btn-stop').disabled = true;
  $('#btn-stop').textContent = 'Stopping...';
  await chrome.runtime.sendMessage({ action: 'stopProcessing' });

  const save = confirm('Save progress so you can resume later?');
  if (!save) {
    await chrome.storage.local.remove('resumeState');
  }
  const status = await chrome.runtime.sendMessage({ action: 'getProcessingStatus' });
  updateUI(status);
  $('#btn-stop').disabled = false;
  $('#btn-stop').textContent = 'Stop';
}

async function handleSave() {
  const result = await chrome.runtime.sendMessage({ action: 'downloadCurrentResults' });
  if (!result.success) {
    alert(result.reason || 'No results to save.');
  }
}

async function handleResume() {
  if (confirm('Resume processing where you left off?')) {
    openDashboard('?action=resume');
  }
}

function openDashboard(query = '') {
  chrome.tabs.create({ url: chrome.runtime.getURL(`dashboard/dashboard.html${query}`) });
  window.close();
}

document.addEventListener('DOMContentLoaded', init);
