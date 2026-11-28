const API_BASE = 'https://www.googleapis.com/youtube/v3/';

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

async function fetchChannel(params, apiKey) {
  const qs = new URLSearchParams({ ...params, part: 'statistics,snippet', key: apiKey });
  const resp = await fetch(`${API_BASE}channels?${qs}`);
  if (!resp.ok) {
    const body = await resp.json().catch(() => ({}));
    const reason = body.error?.errors?.[0]?.reason || '';
    if (resp.status === 403 && reason === 'quotaExceeded') {
      return { error: 'YouTube API quota exceeded', followers: 'N/A', status: 'Quota Exceeded' };
    }
    if (resp.status === 403) {
      return { error: 'YouTube API key invalid or restricted', followers: 'N/A', status: 'API Key Error' };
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

async function searchForChannel(handle, apiKey) {
  const qs = new URLSearchParams({
    part: 'snippet', type: 'channel', q: handle, maxResults: '1', key: apiKey,
  });
  const resp = await fetch(`${API_BASE}search?${qs}`);
  if (!resp.ok) return null;
  const data = await resp.json();
  if (!data.items || data.items.length === 0) return null;
  return data.items[0].snippet?.channelId || null;
}

export async function fetchYouTubeViaAPI(username, apiKey) {
  if (!apiKey) return { error: 'No YouTube API key configured', followers: 'N/A', status: 'No API Key' };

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
      const result = await fetchChannel({ id: value }, apiKey);
      if (result?.error) return result;
      if (result) return result;
      return { followers: 'N/A', lastPosted: 'N/A', status: 'Channel Not Found' };
    }

    let result = await fetchChannel({ forHandle: value }, apiKey);
    if (result?.error) return result;
    if (result) return result;

    const channelId = await searchForChannel(value, apiKey);
    if (channelId) {
      result = await fetchChannel({ id: channelId }, apiKey);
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
    if (reason === 'quotaExceeded') return { valid: true, error: 'Key is valid but quota is exceeded' };
    return { valid: false, error: body.error?.message || `HTTP ${resp.status}` };
  } catch (e) {
    return { valid: false, error: e.message };
  }
}
