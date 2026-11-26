chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL('dashboard/dashboard.html') });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'processEntries') {
    processEntries(message.entries, message.settings).then(sendResponse);
    return true;
  }
  if (message.action === 'checkLoginStatus') {
    checkLoginStatus().then(sendResponse);
    return true;
  }
  if (message.action === 'checkBlueskyProfile') {
    fetchBlueskyProfile(message.handle, message.appPassword).then(sendResponse);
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
  return false;
});

async function checkLoginStatus() {
  const platforms = {
    'X / Twitter': { url: '.x.com', names: ['auth_token', 'ct0'] },
    'Instagram': { url: '.instagram.com', names: ['sessionid', 'ds_user_id'] },
    'Facebook': { url: '.facebook.com', names: ['c_user', 'xs'] },
    'YouTube / Google': { url: '.youtube.com', names: ['SID', 'SSID'] },
  };

  const results = {};
  for (const [name, config] of Object.entries(platforms)) {
    let loggedIn = false;
    for (const cookieName of config.names) {
      try {
        const cookie = await chrome.cookies.get({ url: `https://${config.url.replace(/^\./, 'www.')}`, name: cookieName });
        if (cookie && cookie.value) {
          loggedIn = true;
          break;
        }
      } catch {
        // Cookie access may fail silently
      }
    }
    results[name] = loggedIn;
  }

  return results;
}

async function processEntries(entries, settings) {
  const results = [];
  const total = entries.length;

  for (let i = 0; i < total; i++) {
    const entry = entries[i];
    const platform = entry.platform.toLowerCase();
    let result = { member: entry.member, platform: entry.platform, username: entry.username };

    try {
      if (platform === 'bluesky') {
        const data = await fetchBlueskyProfile(entry.username, settings.blueskyAppPassword, settings.blueskyHandle);
        Object.assign(result, data);
      } else if (platform === 'wikipedia') {
        const data = await checkWikipedia(entry.username);
        Object.assign(result, data);
      } else if (platform === 'website') {
        const data = await checkWebsite(entry.username);
        Object.assign(result, data);
      } else {
        const data = await scrapeProfile(platform, entry.username);
        Object.assign(result, data);
      }
    } catch (e) {
      result.error = e.message;
      result.followers = 'Error';
      result.lastPosted = 'Error';
      result.status = 'Error';
    }

    result.checkedAt = new Date().toISOString();
    results.push(result);

    chrome.runtime.sendMessage({
      action: 'progressUpdate',
      current: i + 1,
      total,
      entry: result,
    }).catch(() => {});
  }

  return results;
}

async function scrapeProfile(platform, username) {
  const url = buildProfileURL(platform, username);
  if (!url) return { error: `Cannot build URL for ${platform}: ${username}` };

  const tab = await chrome.tabs.create({ url, active: false });

  await new Promise((resolve) => {
    const listener = (tabId, info) => {
      if (tabId === tab.id && info.status === 'complete') {
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    };
    chrome.tabs.onUpdated.addListener(listener);
  });

  await new Promise(r => setTimeout(r, 3000));

  const platformKey = normalizePlatform(platform);
  let data;
  try {
    const response = await chrome.tabs.sendMessage(tab.id, {
      action: 'scrape',
      platform: platformKey,
    });
    data = response || { error: 'No response from content script' };
  } catch (e) {
    data = { error: `Scraping failed: ${e.message}` };
  }

  await chrome.tabs.remove(tab.id);
  return data;
}

function normalizePlatform(platform) {
  const p = platform.toLowerCase().trim();
  if (p === 'x' || p === 'twitter') return 'x';
  if (p === 'instagram') return 'instagram';
  if (p === 'facebook') return 'facebook';
  if (p === 'youtube') return 'youtube';
  return p;
}

function buildProfileURL(platform, username) {
  const p = platform.toLowerCase().trim();
  let handle = username.replace(/^@/, '').trim();

  if (username.startsWith('http://') || username.startsWith('https://')) {
    return username;
  }

  switch (p) {
    case 'x':
    case 'twitter':
      return `https://x.com/${handle}`;
    case 'instagram':
      return `https://www.instagram.com/${handle}/`;
    case 'facebook':
      return `https://www.facebook.com/${handle}`;
    case 'youtube':
      if (handle.startsWith('UC') || handle.startsWith('UC')) {
        return `https://www.youtube.com/channel/${handle}`;
      }
      return `https://www.youtube.com/@${handle}`;
    default:
      return null;
  }
}

async function fetchBlueskyProfile(handle, appPassword, authHandle) {
  let cleanHandle = handle.replace(/^@/, '').trim();

  try {
    const resp = await fetch(
      `https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(cleanHandle)}`
    );
    if (!resp.ok) {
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
    return { error: e.message, followers: 'N/A', status: 'Error' };
  }
}

async function checkWikipedia(urlOrTitle) {
  let title;
  if (urlOrTitle.startsWith('http')) {
    const match = urlOrTitle.match(/\/wiki\/(.+)/);
    title = match ? decodeURIComponent(match[1]) : urlOrTitle;
  } else {
    title = urlOrTitle;
  }

  try {
    const apiUrl = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&prop=revisions&rvprop=timestamp&rvlimit=1&format=json&origin=*`;
    const resp = await fetch(apiUrl);
    const data = await resp.json();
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
    return { error: e.message, status: 'Error' };
  }
}

async function checkWebsite(url) {
  if (!url.startsWith('http')) url = 'https://' + url;

  try {
    const resp = await fetch(url, { method: 'HEAD', mode: 'no-cors' });
    return {
      followers: 'N/A',
      lastPosted: 'N/A',
      status: 'Accessible',
    };
  } catch {
    try {
      const resp = await fetch(url, { mode: 'no-cors' });
      return {
        followers: 'N/A',
        lastPosted: 'N/A',
        status: resp.ok ? 'Accessible' : `HTTP ${resp.status}`,
      };
    } catch (e) {
      return {
        followers: 'N/A',
        lastPosted: 'N/A',
        status: 'Unreachable',
      };
    }
  }
}
