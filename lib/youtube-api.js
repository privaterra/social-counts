const API_BASE = 'https://www.googleapis.com/youtube/v3/';
const OAUTH_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly';
const OAUTH_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';

function extractFromURL(url) {
  try {
    const u = new URL(url);
    const path = u.pathname;
    const channelMatch = path.match(/\/channel\/(UC[\w-]+)/);
    if (channelMatch) return { type: 'id', value: channelMatch[1] };
    const handleMatch = path.match(/\/@?([\w.-]+)/);
    if (handleMatch) return { type: 'handle', value: handleMatch[1] };
    const userMatch = path.match(/\/user\/([\w.-]+)/);
    if (userMatch) return { type: 'handle', value: userMatch[1] };
    const cMatch = path.match(/\/c\/([\w.-]+)/);
    if (cMatch) return { type: 'handle', value: cMatch[1] };
  } catch {}
  return null;
}

function buildHeaders(auth) {
  if (auth.accessToken) {
    return { Authorization: `Bearer ${auth.accessToken}` };
  }
  return {};
}

function buildAuthParams(auth) {
  if (auth.apiKey) return { key: auth.apiKey };
  return {};
}

async function fetchChannel(params, auth) {
  const qs = new URLSearchParams({ ...params, part: 'statistics,snippet', ...buildAuthParams(auth) });
  const resp = await fetch(`${API_BASE}channels?${qs}`, { headers: buildHeaders(auth) });
  if (!resp.ok) {
    const body = await resp.json().catch(() => ({}));
    const reason = body.error?.errors?.[0]?.reason || '';
    const msg = body.error?.message || '';
    if (resp.status === 403 && reason === 'quotaExceeded') {
      return { error: 'YouTube API quota exceeded', followers: 'N/A', status: 'Quota Exceeded' };
    }
    if (resp.status === 401 || (resp.status === 403 && msg.includes('OAuth2'))) {
      return { error: 'Authentication failed. Try re-signing in with Google OAuth2, or check that YouTube Data API v3 is enabled in your Google Cloud project.', followers: 'N/A', status: 'Auth Error' };
    }
    if (resp.status === 403) {
      return { error: 'API access denied. Ensure "YouTube Data API v3" is enabled at console.cloud.google.com and the key has no IP/referrer restrictions blocking this extension.', followers: 'N/A', status: 'API Key Error' };
    }
    return { error: `YouTube API error: HTTP ${resp.status}`, followers: 'N/A', status: 'Error' };
  }
  const data = await resp.json();
  if (!data.items || data.items.length === 0) return null;
  const ch = data.items[0];
  const stats = ch.statistics || {};
  return {
    followers: stats.hiddenSubscriberCount ? 'N/A' : String(stats.subscriberCount ?? 'N/A'),
    lastPosted: 'N/A',
    status: 'Active',
  };
}

async function searchForChannel(handle, auth) {
  const qs = new URLSearchParams({
    part: 'snippet', type: 'channel', q: handle, maxResults: '1', ...buildAuthParams(auth),
  });
  const resp = await fetch(`${API_BASE}search?${qs}`, { headers: buildHeaders(auth) });
  if (!resp.ok) return null;
  const data = await resp.json();
  if (!data.items || data.items.length === 0) return null;
  return data.items[0].snippet?.channelId || null;
}

export async function fetchYouTubeViaAPI(username, apiKeyOrToken, authMethod) {
  const auth = authMethod === 'oauth2'
    ? { accessToken: apiKeyOrToken }
    : { apiKey: apiKeyOrToken };

  if (!apiKeyOrToken) return { error: 'No YouTube credentials configured', followers: 'N/A', status: 'No Credentials' };

  let type = 'handle';
  let value = username.replace(/^@/, '').trim();

  if (username.startsWith('https://') || username.startsWith('http://')) {
    const parsed = extractFromURL(username);
    if (parsed) {
      type = parsed.type;
      value = parsed.value;
    } else {
      return { error: 'Cannot parse YouTube URL', followers: 'N/A', status: 'Invalid URL' };
    }
  } else if (value.startsWith('UC') && value.length >= 20) {
    type = 'id';
  }

  try {
    if (type === 'id') {
      const result = await fetchChannel({ id: value }, auth);
      if (result?.error) return result;
      if (result) return result;
      return { followers: 'N/A', lastPosted: 'N/A', status: 'Channel Not Found' };
    }

    let result = await fetchChannel({ forHandle: value }, auth);
    if (result?.error) return result;
    if (result) return result;

    const channelId = await searchForChannel(value, auth);
    if (channelId) {
      result = await fetchChannel({ id: channelId }, auth);
      if (result?.error) return result;
      if (result) return result;
    }

    return { followers: 'N/A', lastPosted: 'N/A', status: 'Channel Not Found' };
  } catch (e) {
    return { error: e.message, followers: 'N/A', status: 'Error' };
  }
}

export async function validateYouTubeApiKey(apiKey) {
  if (!apiKey || !apiKey.trim()) return { valid: false, error: 'API key is empty' };
  try {
    const qs = new URLSearchParams({ part: 'snippet', id: 'UC_x5XG1OV2P6uZZ5FSM9Ttw', key: apiKey.trim() });
    const resp = await fetch(`${API_BASE}channels?${qs}`);
    if (resp.ok) return { valid: true };
    const body = await resp.json().catch(() => ({}));
    const reason = body.error?.errors?.[0]?.reason || '';
    const msg = body.error?.message || '';
    if (reason === 'quotaExceeded') return { valid: true, warning: 'Key is valid but quota is exceeded' };
    if (msg.includes('OAuth2') || msg.includes('API keys are not supported')) {
      return {
        valid: false,
        error: 'API keys require "YouTube Data API v3" to be enabled. Go to console.cloud.google.com > APIs & Services > Enable APIs, search "YouTube Data API v3" and enable it. Alternatively, use Google Sign-In (OAuth2) instead.',
        needsOAuth: true,
      };
    }
    return { valid: false, error: body.error?.message || `HTTP ${resp.status}` };
  } catch (e) {
    return { valid: false, error: e.message };
  }
}

export async function validateOAuthToken(accessToken) {
  if (!accessToken) return { valid: false, error: 'No access token' };
  try {
    const qs = new URLSearchParams({ part: 'snippet', id: 'UC_x5XG1OV2P6uZZ5FSM9Ttw' });
    const resp = await fetch(`${API_BASE}channels?${qs}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (resp.ok) return { valid: true };
    const body = await resp.json().catch(() => ({}));
    return { valid: false, error: body.error?.message || `HTTP ${resp.status}` };
  } catch (e) {
    return { valid: false, error: e.message };
  }
}

export function getOAuthURL(clientId, redirectURL, state) {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectURL,
    response_type: 'token',
    scope: OAUTH_SCOPE,
    prompt: 'consent',
    state,
  });
  return `${OAUTH_AUTH_URL}?${params}`;
}

export { OAUTH_SCOPE };
