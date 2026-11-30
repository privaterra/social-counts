# Social Counts v1.6.0

## Highlights

- **Database import** — load a JSON or CSV export back into a database
- **Security hardening** — protection against crafted input CSVs and untrusted pages
- **Wikimedia Enterprise API** (since 1.5.0) — Wikipedia watcher counts with automatic token refresh
- **Databases, Reports, Statistics and the YouTube Data API** (since 1.4.0)

This release covers everything since v1.3.0.

## New in 1.6.0

### Database import
On the **Database** tab, import a file into a new or existing database:
- **JSON**: the database JSON export. Restores entries and run history.
- **CSV**: the database CSV export (keeps first-seen followers and dates) or the results output CSV. Needs `Member`, `Platform` and `Username` columns.
- Entries with the same platform and username are replaced; all others are kept. Files over 50 MB are rejected.

### Security
- Full profile URLs in the input CSV are opened only if they use `https` and belong to that row's platform (for example `facebook.com` for a Facebook row). A crafted row can no longer open an arbitrary site in a tab where you're logged in.
- Website checks refuse local-network and private addresses (`localhost`, `192.168.x.x`, cloud metadata addresses) and are sent without cookies.
- The background worker accepts commands only from the extension's own dashboard and popup, never from scripts running on social media pages.
- Exported CSVs are protected against spreadsheet formula injection. `@handles` and negative numbers are left unchanged.
- Google sign-in for YouTube now verifies an anti-forgery `state` value, and the access token is no longer passed to the dashboard page.
- Fixed escaping of quotes in dropdowns built from CSV data. Imported fields are stored as plain text, and export filenames are sanitized.

### Behaviour changes
- A row whose Username is a disallowed URL now ends with status **Invalid URL**. It is not opened and does not count toward rate-limit detection.
- Exported cells starting with `=`, `+` or similar now begin with `'` so Excel and Google Sheets show them as text.

### Docs
- Corrected an earlier claim: `chrome.storage.local` is **not** encrypted at rest. Saved credentials are kept unencrypted in your Chrome profile, so use a dedicated Bluesky app password and a Wikimedia Enterprise account used only for this tool.
- Added troubleshooting for "Not Obtained" results (usually personal Facebook profiles or private Instagram accounts) and "Invalid URL".
- Fixed the output CSV column list, which was missing `Process Status`.

## Included from 1.5.0

- Optional **Wikimedia Enterprise API** for Wikipedia lookups, adding watcher counts and article metadata
- Logs in with your Enterprise account, refreshes 24-hour access tokens automatically, and logs in again when the 90-day refresh token expires
- Falls back to the free MediaWiki API whenever the Enterprise API isn't available

## Included from 1.4.x

- **Databases**: named databases that keep results across runs and track first-seen follower counts for growth. Export as JSON, CSV or SQL.
- **Report tab**: success, error, skipped and not-obtained counts, an issues table, and a CSV of failed entries to re-run.
- **Statistics tab**: per-platform stats and Top 10 rankings by followers and growth, filterable by platform and chamber (Senate/House). Can be saved as a text report.
- **YouTube Data API v3** (optional): faster subscriber lookups using an API key or Google sign-in (OAuth2), with clearer setup errors.
- Fixed processing getting stuck at 0/0.
- Added a privacy policy and Chrome Web Store listing details.

## Upgrading

Reload the extension from `chrome://extensions` (or install the new package). Settings and databases are kept.

The new `identity` permission (for Google sign-in) and the Wikimedia Enterprise and Google API host permissions arrived in 1.4.0 and 1.5.0. If you're coming from 1.3.0, Chrome may ask you to approve them.
