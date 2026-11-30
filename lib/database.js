// Social Counts — IndexedDB database module
import { neutralizeFormula } from './csv.js';

const DB_NAME = 'socialCountsDB';
const DB_VERSION = 1;

let dbPromise = null;

function entryKey(collectionName, platform, username) {
  const u = (username || '').replace(/^@/, '').trim().toLowerCase();
  return `${collectionName}\0${platform.toLowerCase()}\0${u}`;
}

function openDB() {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === 'undefined') {
    dbPromise = Promise.resolve(null);
    return dbPromise;
  }
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('collections')) {
        db.createObjectStore('collections', { keyPath: 'name' });
      }
      if (!db.objectStoreNames.contains('entries')) {
        const store = db.createObjectStore('entries', { keyPath: 'id' });
        store.createIndex('collection', 'collectionName', { unique: false });
      }
      if (!db.objectStoreNames.contains('runs')) {
        const store = db.createObjectStore('runs', { keyPath: 'id', autoIncrement: true });
        store.createIndex('collection', 'collectionName', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

function txPromise(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function reqPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listCollections() {
  const db = await openDB();
  if (!db) return [];
  const tx = db.transaction('collections', 'readonly');
  return reqPromise(tx.objectStore('collections').getAll());
}

export async function createCollection(name) {
  const db = await openDB();
  if (!db) return null;
  const collection = {
    name,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    isDefault: false,
  };
  const tx = db.transaction('collections', 'readwrite');
  tx.objectStore('collections').add(collection);
  await txPromise(tx);
  return collection;
}

export async function deleteCollection(name) {
  const db = await openDB();
  if (!db) return;
  const tx = db.transaction(['collections', 'entries', 'runs'], 'readwrite');
  tx.objectStore('collections').delete(name);

  const entryIndex = tx.objectStore('entries').index('collection');
  const entryCursor = entryIndex.openCursor(IDBKeyRange.only(name));
  await new Promise((resolve) => {
    entryCursor.onsuccess = (e) => {
      const cursor = e.target.result;
      if (cursor) { cursor.delete(); cursor.continue(); } else { resolve(); }
    };
    entryCursor.onerror = () => resolve();
  });

  const runIndex = tx.objectStore('runs').index('collection');
  const runCursor = runIndex.openCursor(IDBKeyRange.only(name));
  await new Promise((resolve) => {
    runCursor.onsuccess = (e) => {
      const cursor = e.target.result;
      if (cursor) { cursor.delete(); cursor.continue(); } else { resolve(); }
    };
    runCursor.onerror = () => resolve();
  });

  await txPromise(tx);
}

export async function renameCollection(oldName, newName) {
  const db = await openDB();
  if (!db) return;
  const entries = await getCollectionEntries(oldName);
  const runs = await getRuns(oldName);
  const collections = await listCollections();
  const oldCol = collections.find(c => c.name === oldName);
  const wasDefault = oldCol?.isDefault || false;

  await deleteCollection(oldName);
  await createCollection(newName);
  if (wasDefault) await setDefaultCollection(newName);

  if (entries.length > 0) {
    const tx = db.transaction('entries', 'readwrite');
    const store = tx.objectStore('entries');
    for (const entry of entries) {
      entry.collectionName = newName;
      entry.id = entryKey(newName, entry.platform, entry.username);
      store.put(entry);
    }
    await txPromise(tx);
  }

  if (runs.length > 0) {
    const tx = db.transaction('runs', 'readwrite');
    const store = tx.objectStore('runs');
    for (const run of runs) {
      run.collectionName = newName;
      delete run.id;
      store.add(run);
    }
    await txPromise(tx);
  }
}

export async function setDefaultCollection(name) {
  const db = await openDB();
  if (!db) return;
  const collections = await listCollections();
  const tx = db.transaction('collections', 'readwrite');
  const store = tx.objectStore('collections');
  for (const c of collections) {
    c.isDefault = (c.name === name);
    c.updatedAt = new Date().toISOString();
    store.put(c);
  }
  await txPromise(tx);
}

export async function getDefaultCollection() {
  const collections = await listCollections();
  return collections.find(c => c.isDefault) || collections[0] || null;
}

export async function getEntry(collectionName, platform, username) {
  const db = await openDB();
  if (!db) return null;
  const id = entryKey(collectionName, platform, username);
  const tx = db.transaction('entries', 'readonly');
  return reqPromise(tx.objectStore('entries').get(id)) || null;
}

export async function upsertEntry(collectionName, result) {
  const db = await openDB();
  if (!db) return null;
  const id = entryKey(collectionName, result.platform, result.username);
  const existing = await getEntry(collectionName, result.platform, result.username);

  const entry = {
    id,
    collectionName,
    member: result.member,
    platform: result.platform,
    username: result.username,
    followers: result.followers,
    lastPosted: result.lastPosted,
    status: result.status || result.error || '',
    processStatus: result.processStatus,
    checkedAt: result.checkedAt,
    firstFollowers: existing ? existing.firstFollowers : result.followers,
    firstCheckedAt: existing ? existing.firstCheckedAt : result.checkedAt,
    previousFollowers: existing ? existing.followers : null,
    isExisting: !!existing,
  };

  const tx = db.transaction('entries', 'readwrite');
  tx.objectStore('entries').put(entry);
  await txPromise(tx);
  return entry;
}

export async function getCollectionEntries(collectionName) {
  const db = await openDB();
  if (!db) return [];
  const tx = db.transaction('entries', 'readonly');
  const index = tx.objectStore('entries').index('collection');
  return reqPromise(index.getAll(IDBKeyRange.only(collectionName)));
}

export async function getCollectionEntryCount(collectionName) {
  const db = await openDB();
  if (!db) return 0;
  const tx = db.transaction('entries', 'readonly');
  const index = tx.objectStore('entries').index('collection');
  return reqPromise(index.count(IDBKeyRange.only(collectionName)));
}

export async function saveRun(runData) {
  const db = await openDB();
  if (!db) return null;
  const tx = db.transaction('runs', 'readwrite');
  const id = await reqPromise(tx.objectStore('runs').add(runData));
  await txPromise(tx);
  return id;
}

export async function getLastRun(collectionName) {
  const db = await openDB();
  if (!db) return null;
  const tx = db.transaction('runs', 'readonly');
  const index = tx.objectStore('runs').index('collection');
  return new Promise((resolve) => {
    const req = index.openCursor(IDBKeyRange.only(collectionName), 'prev');
    req.onsuccess = () => resolve(req.result?.value || null);
    req.onerror = () => resolve(null);
  });
}

export async function getRuns(collectionName) {
  const db = await openDB();
  if (!db) return [];
  const tx = db.transaction('runs', 'readonly');
  const index = tx.objectStore('runs').index('collection');
  return reqPromise(index.getAll(IDBKeyRange.only(collectionName)));
}

function csvEscape(val) {
  if (val == null) return '';
  const s = neutralizeFormula(String(val));
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

export async function exportAsJSON(collectionName) {
  const entries = await getCollectionEntries(collectionName);
  const runs = await getRuns(collectionName);
  return JSON.stringify({
    collectionName,
    exportedAt: new Date().toISOString(),
    entryCount: entries.length,
    entries,
    runs,
  }, null, 2);
}

export async function exportAsCSV(collectionName) {
  const entries = await getCollectionEntries(collectionName);
  const headers = [
    'Member', 'Platform', 'Username', 'Followers', 'First Followers',
    'Change', 'Change %', 'Last Updated', 'Status', 'Process Status',
    'First Checked', 'Last Checked',
  ];
  const lines = [headers.map(csvEscape).join(',')];
  for (const e of entries) {
    const cur = parseFloat(e.followers);
    const first = parseFloat(e.firstFollowers);
    const change = (!isNaN(cur) && !isNaN(first)) ? String(cur - first) : 'N/A';
    const changePct = (!isNaN(cur) && !isNaN(first) && first > 0)
      ? ((cur - first) / first * 100).toFixed(2) + '%'
      : 'N/A';
    const row = [
      e.member, e.platform, e.username,
      e.followers || 'N/A', e.firstFollowers || 'N/A',
      change, changePct,
      e.lastPosted || 'N/A', e.status || 'N/A', e.processStatus || 'N/A',
      e.firstCheckedAt || 'N/A', e.checkedAt || 'N/A',
    ];
    lines.push(row.map(csvEscape).join(','));
  }
  return lines.join('\n');
}

export async function importFromCSV(collectionName, csvText) {
  const db = await openDB();
  if (!db) throw new Error('Database not available');

  const lines = csvText.trim().split(/\r?\n/);
  if (lines.length < 2) throw new Error('CSV has no data rows');

  const headers = parseCsvLine(lines[0]).map(h => h.trim().toLowerCase());
  const required = ['member', 'platform', 'username'];
  for (const r of required) {
    if (!headers.includes(r)) throw new Error(`Missing required column: "${r}"`);
  }

  const col = (row, name) => {
    const idx = headers.indexOf(name);
    return idx >= 0 ? (row[idx] || '').trim() : '';
  };

  let imported = 0;
  let skipped = 0;
  const now = new Date().toISOString();

  const tx = db.transaction('entries', 'readwrite');
  const store = tx.objectStore('entries');

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const values = parseCsvLine(line);
    const platform = col(values, 'platform');
    const username = col(values, 'username');
    const member = col(values, 'member');
    if (!platform || !username) { skipped++; continue; }

    const id = entryKey(collectionName, platform, username);
    const followers = col(values, 'followers') || 'N/A';
    const firstFollowers = col(values, 'first followers') || followers;
    const lastPosted = col(values, 'last updated') || null;
    const status = col(values, 'status') || '';
    const processStatus = col(values, 'process status') || 'ok';
    const firstCheckedAt = col(values, 'first checked') || now;
    const checkedAt = col(values, 'last checked') || col(values, 'checked at') || now;

    const entry = {
      id,
      collectionName,
      member,
      platform,
      username,
      followers: followers !== 'N/A' ? followers : null,
      lastPosted: lastPosted !== 'N/A' ? lastPosted : null,
      status: status !== 'N/A' ? status : '',
      processStatus: processStatus !== 'N/A' ? processStatus : 'ok',
      firstFollowers: firstFollowers !== 'N/A' ? firstFollowers : null,
      firstCheckedAt: firstCheckedAt !== 'N/A' ? firstCheckedAt : now,
      checkedAt: checkedAt !== 'N/A' ? checkedAt : now,
      previousFollowers: null,
      isExisting: false,
    };

    store.put(entry);
    imported++;
  }

  await txPromise(tx);
  return { imported, skipped };
}

export async function importFromJSON(collectionName, jsonText) {
  const db = await openDB();
  if (!db) throw new Error('Database not available');

  const data = JSON.parse(jsonText);
  const entries = data.entries || data;
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error('JSON contains no entries array');
  }

  let imported = 0;
  let skipped = 0;
  const now = new Date().toISOString();

  const tx = db.transaction('entries', 'readwrite');
  const store = tx.objectStore('entries');

  const str = (v) => (v == null || typeof v === 'object') ? null : String(v);

  for (const e of entries) {
    if (!e || typeof e !== 'object') { skipped++; continue; }
    const platform = str(e.platform);
    const username = str(e.username);
    if (!platform || !username) { skipped++; continue; }
    const id = entryKey(collectionName, platform, username);
    const followers = str(e.followers);
    const entry = {
      id,
      collectionName,
      member: str(e.member) || '',
      platform,
      username,
      followers,
      lastPosted: str(e.lastPosted),
      status: str(e.status) || '',
      processStatus: str(e.processStatus) || 'ok',
      firstFollowers: str(e.firstFollowers) ?? followers,
      firstCheckedAt: str(e.firstCheckedAt) || now,
      checkedAt: str(e.checkedAt) || now,
      previousFollowers: str(e.previousFollowers),
      isExisting: false,
    };
    store.put(entry);
    imported++;
  }

  await txPromise(tx);

  if (data.runs && Array.isArray(data.runs) && data.runs.length > 0) {
    const runTx = db.transaction('runs', 'readwrite');
    const runStore = runTx.objectStore('runs');
    for (const run of data.runs) {
      if (!run || typeof run !== 'object' || Array.isArray(run)) continue;
      run.collectionName = collectionName;
      delete run.id;
      runStore.add(run);
    }
    await txPromise(runTx);
  }

  return { imported, skipped };
}

function parseCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') { current += '"'; i++; }
      else if (ch === '"') { inQuotes = false; }
      else { current += ch; }
    } else {
      if (ch === '"') { inQuotes = true; }
      else if (ch === ',') { result.push(current); current = ''; }
      else { current += ch; }
    }
  }
  result.push(current);
  return result;
}

export async function exportAsSQL(collectionName) {
  const entries = await getCollectionEntries(collectionName);
  const tableName = collectionName.replace(/[^a-zA-Z0-9_]/g, '_');
  const sqlEsc = (v) => v == null ? 'NULL' : "'" + String(v).replace(/'/g, "''") + "'";

  let sql = `CREATE TABLE IF NOT EXISTS "${tableName}" (\n`;
  sql += '  member TEXT,\n  platform TEXT,\n  username TEXT,\n';
  sql += '  followers TEXT,\n  first_followers TEXT,\n';
  sql += '  last_posted TEXT,\n  status TEXT,\n  process_status TEXT,\n';
  sql += '  first_checked_at TEXT,\n  checked_at TEXT,\n';
  sql += '  PRIMARY KEY (platform, username)\n);\n\n';

  for (const e of entries) {
    sql += `INSERT OR REPLACE INTO "${tableName}" VALUES (`;
    sql += [
      e.member, e.platform, e.username, e.followers, e.firstFollowers,
      e.lastPosted, e.status, e.processStatus, e.firstCheckedAt, e.checkedAt,
    ].map(sqlEsc).join(', ');
    sql += ');\n';
  }
  return sql;
}
