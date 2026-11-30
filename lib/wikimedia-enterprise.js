const AUTH_BASE = 'https://auth.enterprise.wikimedia.com/v1';
const API_BASE = 'https://api.enterprise.wikimedia.com/v2';

export async function login(username, password) {
  const resp = await fetch(`${AUTH_BASE}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: username.toLowerCase(), password }),
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Login failed (HTTP ${resp.status}): ${text}`);
  }
  const data = await resp.json();
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    idToken: data.id_token,
    expiresIn: data.expires_in || 86400,
    obtainedAt: Date.now(),
  };
}

export async function refreshAccessToken(username, refreshToken) {
  const resp = await fetch(`${AUTH_BASE}/token-refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: username.toLowerCase(), refresh_token: refreshToken }),
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Token refresh failed (HTTP ${resp.status}): ${text}`);
  }
  const data = await resp.json();
  return {
    accessToken: data.access_token,
    idToken: data.id_token,
    expiresIn: data.expires_in || 86400,
    obtainedAt: Date.now(),
  };
}

export function isTokenExpired(obtainedAt, expiresIn) {
  if (!obtainedAt || !expiresIn) return true;
  const expiryMs = obtainedAt + (expiresIn * 1000);
  const bufferMs = 5 * 60 * 1000;
  return Date.now() > (expiryMs - bufferMs);
}

export async function getValidToken(settings) {
  const { wmeUsername, wmeAccessToken, wmeRefreshToken, wmeTokenObtainedAt, wmeTokenExpiresIn } = settings;

  if (!wmeUsername) return null;

  if (wmeAccessToken && !isTokenExpired(wmeTokenObtainedAt, wmeTokenExpiresIn)) {
    return wmeAccessToken;
  }

  if (wmeRefreshToken) {
    try {
      const refreshed = await refreshAccessToken(wmeUsername, wmeRefreshToken);
      await chrome.storage.local.set({
        wmeAccessToken: refreshed.accessToken,
        wmeTokenObtainedAt: refreshed.obtainedAt,
        wmeTokenExpiresIn: refreshed.expiresIn,
      });
      return refreshed.accessToken;
    } catch {
      // Refresh token expired (90 days / 90 uses) — need full re-login
    }
  }

  const { wmePassword } = await chrome.storage.local.get({ wmePassword: '' });
  if (!wmePassword) return null;

  try {
    const tokens = await login(wmeUsername, wmePassword);
    await chrome.storage.local.set({
      wmeAccessToken: tokens.accessToken,
      wmeRefreshToken: tokens.refreshToken,
      wmeTokenObtainedAt: tokens.obtainedAt,
      wmeTokenExpiresIn: tokens.expiresIn,
    });
    return tokens.accessToken;
  } catch {
    return null;
  }
}

export async function validateCredentials(username, password) {
  try {
    const tokens = await login(username, password);
    return { valid: true, tokens };
  } catch (e) {
    return { valid: false, error: e.message };
  }
}

export async function fetchArticle(title, accessToken) {
  const resp = await fetch(`${API_BASE}/articles/${encodeURIComponent(title)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      filters: [{ field: 'is_part_of.identifier', value: 'enwiki' }],
      fields: ['name', 'date_modified', 'url', 'abstract', 'watchers_count', 'is_part_of'],
    }),
  });

  if (resp.status === 401) {
    throw new Error('TOKEN_EXPIRED');
  }
  if (resp.status === 404) {
    return null;
  }
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Enterprise API error (HTTP ${resp.status}): ${text}`);
  }

  return await resp.json();
}

export async function checkWikipediaEnterprise(urlOrTitle, settings) {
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

  const accessToken = await getValidToken(settings);
  if (!accessToken) {
    return { fallback: true };
  }

  try {
    let article = await fetchArticle(title, accessToken);

    if (!article && article !== null) {
      return { fallback: true };
    }

    if (article === null) {
      return { followers: 'N/A', lastPosted: 'N/A', status: 'Page Not Found', source: 'enterprise' };
    }

    return {
      followers: article.watchers_count != null ? String(article.watchers_count) : 'N/A',
      lastPosted: article.date_modified || 'N/A',
      status: 'Exists',
      source: 'enterprise',
    };
  } catch (e) {
    if (e.message === 'TOKEN_EXPIRED') {
      await chrome.storage.local.set({ wmeAccessToken: '' });
      const retryToken = await getValidToken(settings);
      if (retryToken) {
        try {
          const article = await fetchArticle(title, retryToken);
          if (article === null) {
            return { followers: 'N/A', lastPosted: 'N/A', status: 'Page Not Found', source: 'enterprise' };
          }
          return {
            followers: article.watchers_count != null ? String(article.watchers_count) : 'N/A',
            lastPosted: article.date_modified || 'N/A',
            status: 'Exists',
            source: 'enterprise',
          };
        } catch {
          return { fallback: true };
        }
      }
    }
    return { fallback: true };
  }
}
