const DEFAULTS = {
  defaultInputFileName: 'social-accounts.csv',
  defaultOutputFileName: 'social-counts-output.csv',
  youtubeApiKey: '',
  youtubeAuthMethod: 'apikey',
  youtubeOAuthToken: '',
  youtubeOAuthClientId: '',
  wmeEnabled: false,
  wmeUsername: '',
  wmePassword: '',
  wmeAccessToken: '',
  wmeRefreshToken: '',
  wmeTokenObtainedAt: 0,
  wmeTokenExpiresIn: 0,
  ckEnabled: false,
  ckAppOrigin: 'http://localhost:3210',
  defaultCollection: '',
  throttleEnabled: true,
  throttleDelayScrape: 5,
  throttleDelayApi: 1,
  resumeEnabled: true,
  logEnabled: false,
  logFileName: 'social-counts-log.txt',
  platformDelays: {
    x: 6,
    instagram: 8,
    facebook: 6,
    youtube: 5,
    linkedin: 10,
    bluesky: 1,
    wikipedia: 1,
    website: 1,
    mastodon: 1,
  },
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
