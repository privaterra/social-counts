// "This file comes from Congress Knowledge": the file name Congress Knowledge gives its export,
// the names Social Counts offers for it, and the checks of what that export promises.
// Shared by the dashboard and the Node tests: no chrome.* call. Nothing here is sent anywhere.

// <Congress>-social-media-list-<yyyy>_<mm>_<dd>_<n>.csv, e.g. 120-social-media-list-2026_12_06_1.csv
const CK_NAME = /^([1-9]\d{0,2})-social-media-list-(\d{4})_(\d{2})_(\d{2})_([1-9]\d{0,3})\.csv$/i;

function parts(fileName) {
  const m = CK_NAME.exec(String(fileName ?? '').trim());
  if (!m) return null;
  const [year, month, day] = [Number(m[2]), Number(m[3]), Number(m[4])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return { congress: m[1] };
}

/** True when the name is one Congress Knowledge gives its export. */
export function isCkExportName(fileName) {
  return parts(fileName) !== null;
}

/** The output name offered for an input: its name with -counts added before .csv. */
export function outputNameFor(inputName) {
  const name = String(inputName ?? '').trim();
  const base = name.replace(/\.csv$/i, '');
  return `${base || 'social-counts-output'}-counts.csv`;
}

/** The collection recommended for a Congress Knowledge export, e.g. 120-social-media-list; null for another name. */
export function collectionNameFor(fileName) {
  const p = parts(fileName);
  return p ? `${p.congress}-social-media-list` : null;
}

// Every Platform value Social Counts reads, in any capitals.
export const READABLE_PLATFORMS = [
  'x', 'twitter', 'instagram', 'facebook', 'youtube', 'linkedin',
  'bluesky', 'wikipedia', 'website', 'mastodon',
];

// Rep. First Last (D-OR-03), Sen. First Last (R-OR), Del. First Last (D-DC), Res. Comm. First Last (D-PR).
const CAPITOL_HILL = /^(Rep\.|Sen\.|Del\.|Res\. Comm\.) [^()]+ \(([A-Z]{1,3})-([A-Z]{2})(-(\d{2}|AL))?\)$/;
// A cell that starts with a title, or ends with a (party-state...) part, means to be in that form.
const LOOKS_CAPITOL_HILL = /^(Rep|Sen|Del|Res\.? ?Comm)\b|\(\s*[A-Za-z]{1,3}\s*-\s*[A-Za-z]{2}\b[^)]*\)\s*$/;

const shorten = s => (s.length > 60 ? `${s.slice(0, 57)}...` : s);

function memberProblem(member) {
  const text = String(member ?? '');
  if (!text.trim()) return 'Member is empty';
  if (/[\u0000-\u001f\u007f]/.test(text)) return 'Member holds a control character';
  if (/^[=+\-@]/.test(text)) return 'Member starts with = + - or @';
  const m = CAPITOL_HILL.exec(text);
  if (m) {
    if (m[1] === 'Sen.' && m[4]) return `Member "${shorten(text)}" is a senator with a district`;
    return null;
  }
  if (LOOKS_CAPITOL_HILL.test(text)) {
    return `Member "${shorten(text)}" is not in the Capitol Hill form, such as "Rep. First Last (D-OR-03)" or "Sen. First Last (R-OR)"`;
  }
  return null; // plain text: a contact
}

/**
 * What a Congress Knowledge export promises, checked on parsed rows. `headers` are the heading
 * cells as written; `rows` are parseCSV's rows (keys lowercased). Rows are numbered as in a
 * spreadsheet: the heading is row 1, the first account row 2. Returns a list of warnings
 * (empty when everything fits); a warning never stops a run.
 */
export function checkCkRows(headers, rows) {
  const warnings = [];
  const heads = (headers || []).map(h => String(h).trim());
  const expected = ['Member', 'Platform', 'Username'];
  if (heads.length !== 3 || heads.some((h, i) => h !== expected[i])) {
    warnings.push(`Headings are "${heads.join(', ')}"; a Congress Knowledge export has exactly Member, Platform, Username.`);
  }
  (rows || []).forEach((row, i) => {
    const n = i + 2;
    const platform = String(row.platform ?? '').trim();
    if (!READABLE_PLATFORMS.includes(platform.toLowerCase())) {
      warnings.push(`Row ${n}: Platform "${shorten(platform)}" is not one Social Counts reads.`);
    }
    const problem = memberProblem(row.member);
    if (problem) warnings.push(`Row ${n}: ${problem}.`);
  });
  return warnings;
}
