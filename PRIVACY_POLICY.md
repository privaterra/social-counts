# Privacy Policy — Social Counts Chrome Extension

**Effective date:** 2024-12-01
**Last updated:** 2026-12-07

## Overview

Social Counts is a Chrome extension that gathers publicly available follower counts and account status from social media profiles listed in a user-provided CSV file. All data processing happens locally in the user's browser. The extension does not collect, transmit, or store any user data on external servers.

## Data Collection

**The extension does not collect any personal data.** Specifically:

- No user accounts, names, emails, or identifiers are collected
- No browsing history is recorded or transmitted
- No analytics, telemetry, or usage tracking is performed
- No data is sent to any server operated by the extension developer

## Data Processing

All processing occurs entirely within the user's browser:

- **CSV parsing** — The user selects a local CSV file; it is read and processed in-browser. Marking it as a file from Congress Knowledge only changes the checks, the suggested output file name and the suggested collection; nothing is sent to Congress Knowledge or anywhere else
- **Database import** — JSON or CSV files the user selects for import are read in-browser and written to the local IndexedDB database; they are not uploaded anywhere
- **Result storage** — Results are stored in the browser's IndexedDB (scoped to the extension's origin) and `chrome.storage.local`; both are isolated per-extension by Chrome
- **File downloads** — Output CSV files, database exports (JSON/CSV/SQL), log files, and reports are saved to the user's local download folder via Chrome's downloads API

## Cookies

The extension reads cookies for the following domains solely to detect whether the user is logged in:

- `x.com` / `twitter.com`
- `www.instagram.com`
- `www.facebook.com`
- `www.youtube.com` / `accounts.google.com`
- `www.linkedin.com`

Cookies are checked read-only. The extension **never creates, modifies, or deletes** any cookies.

## Tabs

The extension opens social media profile pages in background tabs to scrape publicly visible data (follower counts, post dates). These tabs are closed immediately after data extraction. No browsing history is recorded, and no tab activity outside the extension's processing is accessed.

## Network Requests

The extension makes outbound requests only to the following (all HTTPS, except a website check for an `http://` URL the user lists):

| Destination | Purpose |
|---|---|
| `public.api.bsky.app` | Bluesky AT Protocol API — retrieve follower counts |
| The Mastodon server named in a row's Username (for example `mastodon.social` in `@user@mastodon.social`) | Look up that public profile (`/api/v1/accounts/lookup`): one request per row, without cookies or login, sending only the account name. Private and local-network addresses are refused |
| `en.wikipedia.org` | MediaWiki API — check page existence and last revision |
| `www.googleapis.com` | YouTube Data API v3 — retrieve subscriber counts (optional, user-configured) |
| `api.enterprise.wikimedia.com` | Wikimedia Enterprise API — retrieve article data including watchers count (optional, user-configured) |
| `auth.enterprise.wikimedia.com` | Wikimedia Enterprise API — authenticate and obtain access tokens (optional, user-configured) |
| Website URLs in the user's CSV (typically `*.house.gov` / `*.senate.gov`) | HTTP HEAD/GET without cookies — verify website accessibility. Private and local-network addresses are refused |
| Social media profile URLs on the supported platforms' own domains | Load profile pages in background tabs for DOM scraping |
| The Congress Knowledge app on the user's own computer (`http://localhost` or `http://127.0.0.1`; optional, off by default) | Results typed into the app's update page and saved by the app's own form; see [Congress Knowledge Option](#congress-knowledge-option) |

No data is sent to any third-party analytics, advertising, or tracking service.

## Congress Knowledge Option

This option is off by default. With it on, the extension reads a list of accounts from an update page of Congress Knowledge, an app running on the user's own computer, and types the results (follower count, latest post date, account status and the time of the reading) into that page's own forms, which the app then saves. That local page is the one new destination, it is on the user's own computer, and it is used only when the user has switched the option on and pressed **Start** on the page. Chrome's permission for that address (`http://localhost` or `http://127.0.0.1`) is asked for at the moment the option is switched on, and given back when it is switched off. While the option is on, the extension's page script is present on the pages of that local address and reads nothing from them except the list on an update page. Such a run uses none of the extension's saved credentials, files or collections, and stores nothing in its storage or database.

## Credential Storage

The following optional credentials may be stored by the user:

| Credential | Storage Location | Purpose |
|---|---|---|
| YouTube API key | `chrome.storage.local` | Authenticate with YouTube Data API v3 |
| YouTube OAuth2 access token | `chrome.storage.local` | Authenticate with YouTube Data API v3 via Google Sign-In |
| YouTube OAuth2 Client ID | `chrome.storage.local` | Initiate the Google OAuth2 sign-in flow |
| Wikimedia Enterprise username and password | `chrome.storage.local` | Authenticate with the Wikimedia Enterprise API |
| Wikimedia Enterprise access token | `chrome.storage.local` | Authorize requests to the Wikimedia Enterprise API (24-hour lifetime, auto-refreshed) |
| Wikimedia Enterprise refresh token | `chrome.storage.local` | Obtain new access tokens without re-entering credentials (90-day lifetime) |

`chrome.storage.local` is isolated per-extension but is not encrypted; it is stored in plain form in your local Chrome profile. YouTube OAuth2 access tokens are short-lived (typically 1 hour) and grant read-only YouTube access. Wikimedia Enterprise access tokens last 24 hours and are automatically refreshed; refresh tokens last 90 days. No credentials are transmitted to any server other than the API endpoint they authenticate against.

## Identity Permission

The `identity` permission is used solely to initiate the optional Google OAuth2 sign-in flow via `chrome.identity.launchWebAuthFlow()`. This opens a Google sign-in window so the user can authorize read-only YouTube access. No identity information is collected, stored, or transmitted by the extension beyond the OAuth2 access token described above.

## Third-Party Services

The extension interacts with third-party services only as described in the Network Requests section above. It does not integrate with any analytics, advertising, crash reporting, or data brokerage services.

## Data Retention

All data is stored locally in the user's browser and persists until the user clears it (by deleting databases, clearing extension storage, or uninstalling the extension). The extension developer has no access to any user data at any time.

## Children's Privacy

The extension does not knowingly collect any data from children under 13 years of age, as it does not collect any personal data from any user.

## Changes to This Policy

Updates to this policy will be reflected in the extension's repository and in the Chrome Web Store listing. The "Last updated" date at the top of this document will be revised accordingly.

## Contact

For questions about this privacy policy, open an issue in the [GitHub repository](https://github.com/privaterra/social-counts/issues).
