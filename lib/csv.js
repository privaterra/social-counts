export function parseCSV(text) {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) return { headers: [], rows: [] };

  const headers = parseLine(lines[0]);
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const values = parseLine(line);
    const row = {};
    headers.forEach((h, idx) => {
      row[h.trim().toLowerCase()] = (values[idx] || '').trim();
    });
    rows.push(row);
  }
  return { headers, rows };
}

function parseLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        result.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
  }
  result.push(current);
  return result;
}

// Neutralize spreadsheet formula injection while keeping @handles, Mastodon @name@server.domain
// handles and negative numbers intact.
const SAFE_AT = /^@[\w.]+$|^@[\w.-]+@[\w-]+(\.[\w-]+)+$/;
export function neutralizeFormula(s) {
  if (!s) return s;
  const c = s[0];
  if (c === '=' || c === '+' || c === '\t' || c === '\r' ||
      (c === '-' && !/^-\d+(\.\d+)?%?$/.test(s)) ||
      (c === '@' && !SAFE_AT.test(s))) {
    return "'" + s;
  }
  return s;
}

export function toCSV(headers, rows) {
  const escape = (val) => {
    const s = neutralizeFormula(String(val ?? ''));
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  };
  const lines = [headers.map(escape).join(',')];
  for (const row of rows) {
    lines.push(headers.map(h => escape(row[h] ?? '')).join(','));
  }
  return lines.join('\n');
}

export function validateCSV(text) {
  const { headers, rows } = parseCSV(text);
  const errors = [];

  const normalized = headers.map(h => h.trim().toLowerCase());
  const required = ['member', 'platform', 'username'];
  for (const req of required) {
    if (!normalized.includes(req)) {
      errors.push(`Missing required header: "${req}"`);
    }
  }

  if (rows.length === 0) {
    errors.push('CSV file has no data rows');
  }

  return { valid: errors.length === 0, errors, headers, rows, rowCount: rows.length };
}
