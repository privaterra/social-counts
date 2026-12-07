// Congress Knowledge update page: reads the accounts the page lists and types each result
// into that account's form, after the person presses Start. Registered only while the
// option is on, for every page of the app's address; idle on any page but an update page.
// Reads only data-ck-* attributes and whether a form holds a role="alert" element.
(() => {
  if (globalThis.__socialCountsCkBridge) return;
  globalThis.__socialCountsCkBridge = true;

  const PLATFORMS = ['x', 'instagram', 'facebook', 'youtube', 'linkedin', 'mastodon'];
  const UPDATE_PATH = /^\/social-updates\/\d{1,12}\/?$/;
  const DIGITS = /^\d{1,12}$/;
  // A reply the service worker still owes is not documented to keep it alive, so long
  // waits are asked for in pieces well under its 30-second idle limit.
  const WAIT_PIECE_SECONDS = 20;
  const SAVE_TIMEOUT_SECONDS = 30;
  const GIVE_UP_AFTER = 4;

  let bar = null;
  let hello = null;      // { key, state: 'pending' | 'ok' | 'denied' }
  let sitting = null;
  let summary = '';
  let notes = [];
  let checkTimer = null;
  let lastCheckAt = 0;

  // --- Waking up ------------------------------------------------------------------

  function scheduleCheck() {
    if (checkTimer) return;
    const delay = Math.max(0, 500 - (Date.now() - lastCheckAt));
    checkTimer = setTimeout(() => {
      checkTimer = null;
      lastCheckAt = Date.now();
      check();
    }, delay);
  }

  function onUpdatePath() {
    return UPDATE_PATH.test(location.pathname);
  }

  function findRoot() {
    if (!onUpdatePath()) return null;
    const roots = document.querySelectorAll('[data-ck-social-run]');
    return roots.length === 1 ? roots[0] : null;
  }

  function runKey(root) {
    return `${location.pathname}|${root.getAttribute('data-ck-social-run')}`;
  }

  function check() {
    const root = findRoot();
    if (!root) {
      removeBar();
      if (sitting) stopSitting(true);
      hello = null;
      summary = '';
      notes = [];
      return;
    }
    const key = runKey(root);
    if (sitting && sitting.key !== key) stopSitting(true);
    if (!hello || hello.key !== key) {
      hello = { key, state: 'pending' };
      summary = '';
      notes = [];
      ask({ action: 'ckHello' }).then((answer) => {
        if (!hello || hello.key !== key) return;
        hello.state = answer && answer.ok === true ? 'ok' : 'denied';
        scheduleCheck();
      });
      return;
    }
    if (hello.state !== 'ok') {
      removeBar();
      return;
    }
    if (!sitting) renderIdle(root);
  }

  async function ask(message) {
    try {
      const answer = await chrome.runtime.sendMessage(message);
      return answer && typeof answer === 'object' ? answer : { ok: false, reason: 'failed' };
    } catch {
      return { ok: false, reason: 'failed' };
    }
  }

  // --- Reading the page -----------------------------------------------------------

  function readCap(root) {
    const raw = root.getAttribute('data-ck-cap') || '';
    if (!/^\d{1,6}$/.test(raw)) return 60;
    return Math.min(500, Math.max(1, parseInt(raw, 10)));
  }

  function readPace(root) {
    const pace = {};
    try {
      const parsed = JSON.parse(root.getAttribute('data-ck-pace') || '{}');
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [name, value] of Object.entries(parsed)) {
          const seconds = Number(value);
          if (Number.isFinite(seconds)) pace[String(name).toLowerCase()] = Math.min(120, Math.max(1, seconds));
        }
      }
    } catch { /* no usable pace: every platform gets the default */ }
    return (platform) => pace[platform] ?? 10;
  }

  function waitingNumbers(root) {
    return [...root.querySelectorAll('[data-ck-account][data-ck-done="no"]')]
      .map(el => el.getAttribute('data-ck-account'))
      .filter(n => DIGITS.test(n));
  }

  function accountElement(root, n) {
    return root.querySelector(`[data-ck-account="${n}"]`);
  }

  // --- The bar --------------------------------------------------------------------

  const BAR_CSS = `
    :host { all: initial; }
    .box {
      font: 13px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif;
      color: #0f172a; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 10px;
      box-shadow: 0 6px 24px rgba(15, 23, 42, 0.18); padding: 10px 12px; max-width: 360px;
      display: flex; flex-direction: column; gap: 6px;
    }
    .row { display: flex; align-items: center; gap: 10px; }
    .line { flex: 1; font-weight: 600; }
    .notes { color: #475569; font-size: 12px; }
    .notes div + div { margin-top: 2px; }
    button {
      font: inherit; font-weight: 600; color: #ffffff; background: #2563eb; border: 0;
      border-radius: 6px; padding: 5px 12px; cursor: pointer;
    }
    button.stop { background: #dc2626; }
    button:focus-visible { outline: 2px solid #1d4ed8; outline-offset: 2px; }
  `;

  function ensureBar() {
    if (!bar) {
      const host = document.createElement('social-counts-bar');
      host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;display:block;';
      const shadow = host.attachShadow({ mode: 'closed' });
      const style = document.createElement('style');
      style.textContent = BAR_CSS;
      const box = document.createElement('div');
      box.className = 'box';
      const row = document.createElement('div');
      row.className = 'row';
      const line = document.createElement('div');
      line.className = 'line';
      line.setAttribute('role', 'status');
      line.setAttribute('aria-live', 'polite');
      const button = document.createElement('button');
      button.type = 'button';
      button.addEventListener('click', onButton);
      const notesEl = document.createElement('div');
      notesEl.className = 'notes';
      row.append(line, button);
      box.append(row, notesEl);
      shadow.append(style, box);
      bar = { host, line, button, notesEl, action: null };
    }
    if (!bar.host.isConnected) document.documentElement.appendChild(bar.host);
    return bar;
  }

  function removeBar() {
    if (bar && bar.host.isConnected) bar.host.remove();
  }

  function setBar(text, action, extra = []) {
    const b = ensureBar();
    b.line.textContent = text;
    b.action = action;
    b.button.hidden = !action;
    b.button.textContent = action === 'stop' ? 'Stop' : action === 'again' ? 'Start again' : 'Start';
    b.button.className = action === 'stop' ? 'stop' : '';
    const lines = [...extra, ...notes].filter(Boolean);
    b.notesEl.replaceChildren(...lines.map((t) => {
      const div = document.createElement('div');
      div.textContent = t;
      return div;
    }));
    b.notesEl.hidden = lines.length === 0;
  }

  function addNote(text) {
    notes.push(text);
    if (notes.length > 4) notes = notes.slice(-4);
  }

  function renderIdle(root) {
    if (root.getAttribute('data-ck-contract') !== '1') {
      setBar('This page needs a newer Social Counts.', null);
      return;
    }
    const waiting = waitingNumbers(root);
    const finished = root.getAttribute('data-ck-state') === 'finished';
    if (finished || waiting.length === 0) {
      setBar(summary || 'Social Counts · nothing left to read on this page.', null,
        summary ? ['Nothing left to read on this page.'] : []);
      return;
    }
    const cap = readCap(root);
    const count = Math.min(cap, waiting.length);
    const countText = waiting.length > cap
      ? `Social Counts · ${count} of ${waiting.length} in this sitting`
      : `Social Counts · ${count} account${count === 1 ? '' : 's'} to read`;
    if (summary) setBar(summary, 'again', [countText]);
    else setBar(countText, 'start');
  }

  function onButton(event) {
    if (!event.isTrusted || !bar) return;
    if (bar.action === 'stop') {
      if (sitting) {
        stopSitting(false);
        setBar('Stopping after the account in hand…', null);
      }
    } else if (bar.action === 'start' || bar.action === 'again') {
      startSitting();
    }
  }

  // --- Waiting --------------------------------------------------------------------

  // Waits in the service worker, so a tab in the background is not slowed down.
  // `token.stop` ends the wait early.
  async function waitSeconds(seconds, token) {
    let left = seconds;
    while (left > 0 && !token.stop) {
      const piece = Math.min(left, WAIT_PIECE_SECONDS);
      const stopped = new Promise((resolve) => { token.wake = () => resolve('stopped'); });
      const answer = await Promise.race([ask({ action: 'ckWait', seconds: Math.max(1, Math.ceil(piece)) }), stopped]);
      token.wake = null;
      if (answer === 'stopped') return;
      if (!answer.ok) {
        // The service worker refused or went away: keep the pace with a local timer instead.
        await new Promise((resolve) => setTimeout(resolve, piece * 1000));
      }
      left -= piece;
    }
  }

  // --- A sitting ------------------------------------------------------------------

  function stopSitting(leftPage) {
    if (!sitting) return;
    sitting.stop = true;
    sitting.leftPage = sitting.leftPage || leftPage;
    if (sitting.wake) sitting.wake();
  }

  function currentRoot(key) {
    const root = findRoot();
    return root && runKey(root) === key ? root : null;
  }

  async function startSitting() {
    const root = findRoot();
    if (!root || sitting || root.getAttribute('data-ck-contract') !== '1') return;
    const key = runKey(root);
    const pace = readPace(root);
    const numbers = waitingNumbers(root).slice(0, readCap(root));
    const s = sitting = { key, stop: false, leftPage: false, wake: null };
    const failuresInARow = {};
    const givenUp = new Set();
    const tried = new Set();
    let read = 0;
    let saved = 0;
    let notSaved = 0;
    let endedBecause = '';
    summary = '';
    notes = [];

    for (let i = 0; i < numbers.length; i++) {
      const n = numbers[i];
      const live = currentRoot(key);
      if (s.stop || !live || live.getAttribute('data-ck-state') === 'finished') break;
      if (tried.has(n)) continue;
      tried.add(n);

      const el = accountElement(live, n);
      if (!el || el.getAttribute('data-ck-done') !== 'no') continue;
      const platform = String(el.getAttribute('data-ck-platform') || '').toLowerCase();
      const username = el.getAttribute('data-ck-username') || '';
      if (!PLATFORMS.includes(platform) || givenUp.has(platform)) continue;

      setBar(`Reading ${i + 1} of ${numbers.length} · ${platform}`, 'stop');
      const answer = await ask({ action: 'ckReadOne', platform, username });
      if (answer.ok !== true || !answer.fields) {
        endedBecause = answer.reason === 'busy'
          ? 'Social Counts is busy with a run of its own. Try again when it has finished.'
          : answer.reason === 'not_allowed'
            ? 'Social Counts is switched off for this page.'
            : 'Social Counts stopped answering. Reload the page to try again.';
        break;
      }
      read++;
      if (s.leftPage || !currentRoot(key)) break;

      const outcome = await saveOne(key, n, answer.fields);
      if (outcome === 'saved') saved++;
      else {
        notSaved++;
        if (outcome === 'refused') addNote(`The app did not accept account ${n}. Look at the page.`);
        else if (outcome === 'timeout') addNote(`Account ${n} was not saved in time.`);
        else if (outcome === 'unfillable') addNote(`Account ${n}'s form was not the expected one, so nothing was typed into it.`);
      }
      if (outcome === 'left') break;

      if (answer.fields.processStatus !== 'ok') {
        failuresInARow[platform] = (failuresInARow[platform] || 0) + 1;
        if (failuresInARow[platform] >= GIVE_UP_AFTER) {
          givenUp.add(platform);
          addNote(`${platform}: ${GIVE_UP_AFTER} readings in a row failed, so its other accounts are left as they are in this sitting.`);
        }
      } else {
        failuresInARow[platform] = 0;
      }

      if (i < numbers.length - 1 && !s.stop) await waitSeconds(pace(platform), s);
    }

    const leftPage = s.leftPage;
    sitting = null;
    if (leftPage) {
      summary = '';
      notes = [];
      removeBar();
      return;
    }
    summary = `Read ${read}. ${saved} saved, ${notSaved} could not be saved.`;
    if (endedBecause) addNote(endedBecause);
    const root2 = findRoot();
    if (root2) renderIdle(root2);
  }

  // --- Filling the form and waiting for the save -----------------------------------

  function fill(form, fields) {
    for (const name of ['followers', 'lastUpdated', 'status', 'processStatus', 'checkedAt']) {
      const box = form.elements.namedItem(name);
      if (!(box instanceof HTMLInputElement)) return false;   // not the form of the contract: do not guess
      box.value = String(fields[name] ?? 'N/A');
      box.dispatchEvent(new Event('input', { bubbles: true }));
      box.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const save = form.querySelector('button[data-ck-save]');
    if (!(save instanceof HTMLButtonElement) || save.disabled) return false;
    form.requestSubmit(save);
    return true;
  }

  async function saveOne(key, n, fields) {
    const root = currentRoot(key);
    const el = root && accountElement(root, n);
    if (!el) return 'left';
    const form = el.querySelector('form');
    if (!(form instanceof HTMLFormElement)) return 'unfillable';
    const alertBefore = form.querySelector('[role="alert"]');
    if (!fill(form, fields)) return 'unfillable';
    return waitForSave(key, n, alertBefore);
  }

  function waitForSave(key, n, alertBefore) {
    return new Promise((resolve) => {
      const timer = { stop: false, wake: null };
      let observer = null;
      const finish = (outcome) => {
        if (timer.stop) return;
        timer.stop = true;
        if (timer.wake) timer.wake();
        if (observer) observer.disconnect();
        resolve(outcome);
      };
      const test = () => {
        if (!onUpdatePath()) return finish('left');
        const root = currentRoot(key);
        if (!root) return;   // the page may be between two drawings: wait for the next change
        const el = accountElement(root, n);
        if (!el) return;
        if (el.getAttribute('data-ck-done') === 'yes') return finish('saved');
        const form = el.querySelector('form');
        const alert = form && form.querySelector('[role="alert"]');
        if (alert && alert !== alertBefore) finish('refused');
      };
      observer = new MutationObserver(test);
      observer.observe(document.documentElement, {
        childList: true, subtree: true, attributes: true,
        attributeFilter: ['data-ck-done', 'role', 'data-ck-social-run'],
      });
      test();
      waitSeconds(SAVE_TIMEOUT_SECONDS, timer).then(() => finish('timeout'));
    });
  }

  // --- Start ----------------------------------------------------------------------

  new MutationObserver(scheduleCheck).observe(document.documentElement, { childList: true, subtree: true });
  addEventListener('popstate', scheduleCheck);
  scheduleCheck();
})();
