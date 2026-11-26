const DEFAULTS = {
  defaultInputFileName: 'social-accounts.csv',
  defaultOutputFileName: 'social-counts-output.csv',
  blueskyHandle: '',
  blueskyAppPassword: '',
};

export async function getSettings() {
  const result = await chrome.storage.local.get(DEFAULTS);
  return result;
}

export async function saveSetting(key, value) {
  await chrome.storage.local.set({ [key]: value });
}

export async function saveSettings(obj) {
  await chrome.storage.local.set(obj);
}
