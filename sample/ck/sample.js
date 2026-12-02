// Stands in for the Congress Knowledge app on the sample pages: saves an account the way
// the app's redraw does (the account's element is replaced), and moves between pages
// without loading a document.

document.addEventListener('submit', (event) => {
  const form = event.target;
  const account = form.closest('[data-ck-account]');
  if (!account) return;
  event.preventDefault();

  const n = account.getAttribute('data-ck-account');
  const value = (name) => form.elements.namedItem(name)?.value ?? '';
  const values = ['followers', 'lastUpdated', 'status', 'processStatus', 'checkedAt', 'run', 'account']
    .map((name) => `${name}=${value(name)}`).join('  ');

  const rejected = new URLSearchParams(location.search).getAll('reject').includes(n);
  if (rejected) {
    form.querySelector('[role="alert"]')?.remove();
    const alert = document.createElement('p');
    alert.setAttribute('role', 'alert');
    alert.className = 'alert';
    alert.textContent = 'The sample page refused these values (?reject in the address).';
    form.append(alert);
    return;
  }

  const saved = account.cloneNode(true);
  saved.setAttribute('data-ck-done', 'yes');
  for (const el of saved.querySelectorAll('input, button')) el.disabled = true;
  const line = document.createElement('p');
  line.className = 'saved';
  line.textContent = `Saved: ${values}`;
  saved.append(line);
  account.replaceWith(saved);

  const root = document.querySelector('[data-ck-social-run]');
  if (root && !root.querySelector('[data-ck-account][data-ck-done="no"]')) root.setAttribute('data-ck-state', 'finished');
});

async function swapIn(path) {
  const response = await fetch(path);
  const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
  document.title = doc.title;
  document.querySelector('main').replaceWith(doc.querySelector('main'));
}

document.addEventListener('click', (event) => {
  const link = event.target.closest('a[data-nav]');
  if (!link) return;
  event.preventDefault();
  history.pushState({}, '', link.getAttribute('href'));
  swapIn(location.pathname);
});

addEventListener('popstate', () => swapIn(location.pathname));
