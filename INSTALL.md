# Social Counts — Installation & Packaging Guide

## Prerequisites

- Google Chrome (version 116 or later, for Manifest V3 support)
- The extension source files (cloned or downloaded from the repository)
- (Optional) A Google Cloud API key or OAuth2 Client ID for YouTube Data API v3
- (Optional) A Wikimedia Enterprise account for enhanced Wikipedia lookups

## Installing as Unpacked Extension (Development)

1. Open Chrome and navigate to `chrome://extensions`
2. Enable **Developer mode** using the toggle in the top-right corner
3. Click **Load unpacked**
4. Select the root folder of the extension (the directory containing `manifest.json`)
5. Chrome will display a permissions prompt listing the capabilities the extension requires. Click **Add extension** to confirm.
6. The extension icon will appear in the Chrome toolbar. Click it to open the popup, then click **Open Dashboard** to begin.

If you make changes to the source code, return to `chrome://extensions` and click the reload icon on the extension's card to apply them.

## Permissions Explained

When installed, Chrome will request approval for the following permissions. Each is required for a specific function:

### Standard Permissions

| Permission | Purpose |
|---|---|
| `storage` | Save user settings (throttle delays, optional API credentials, file defaults), resume state for interrupted runs, and partial results |
| `cookies` | Check whether the user is logged into each social media platform (read-only; no cookies are modified or created) |
| `tabs` | Open background tabs to load social media profile pages for scraping follower counts |
| `scripting` | Scroll an X profile tab the extension opened when its latest post hasn't loaded, and register the Congress Knowledge page script while that option is on |
| `downloads` | Save output files (CSV results, JSON/CSV/SQL database exports, log files) to the user's download folder |
| `identity` | (Optional) Initiate Google OAuth2 sign-in flow for YouTube Data API access |

### Host Permissions

The extension requests access to specific domains. No data is sent to these sites — the extension only reads publicly visible page content or calls public APIs.

| Domain(s) | Purpose |
|---|---|
| `x.com`, `twitter.com` | Load X/Twitter profiles to scrape follower counts via content script |
| `www.instagram.com` | Load Instagram profiles to scrape follower counts from meta tags |
| `www.facebook.com` | Load Facebook pages to scrape follower/like counts from page text |
| `www.youtube.com` | Load YouTube channel pages to scrape subscriber counts |
| `www.linkedin.com` | Load LinkedIn profiles to scrape follower counts from page text |
| `public.api.bsky.app` | Call the public Bluesky API to retrieve profile follower counts (no scraping needed) |
| `en.wikipedia.org` | Call the Wikipedia API to check page existence and last revision date |
| `www.googleapis.com` | (Optional) Call the YouTube Data API v3 for faster, more reliable subscriber count lookups |
| `auth.enterprise.wikimedia.com`, `api.enterprise.wikimedia.com` | (Optional) Sign in to and query the Wikimedia Enterprise API |
| `*.house.gov`, `*.senate.gov` | Perform HEAD/GET requests to verify that congressional member websites are accessible |

Mastodon needs no host permission and nothing to set up: each account is looked up on the server named in its handle, whose public API answers any origin.

### Optional Host Permissions

Not requested at install. Chrome asks for one of these only when you switch on the Congress Knowledge option, for the address you enter, and the extension gives it back when you switch the option off.

| Domain(s) | Purpose |
|---|---|
| `http://localhost/*`, `http://127.0.0.1/*` | Run the extension's page script on the Congress Knowledge app on this computer, so it can fill in that app's update page |

## Setting Up YouTube Data API (Optional)

Using the YouTube Data API is faster and more reliable than tab-based scraping. It avoids false rate-limit detection from channels with hidden subscriber counts.

There are two authentication methods. **Google Sign-In (OAuth2)** is recommended — it is easier to set up and does not require enabling the YouTube Data API separately.

### Method 1: Google Sign-In / OAuth2 (Recommended)

This method uses your Google account to authenticate. No separate API key is needed.

#### Creating OAuth2 Credentials

1. Go to the [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project (or select an existing one)
3. In the left sidebar, navigate to **APIs & Services > OAuth consent screen**
4. Configure the consent screen:
   - Choose **External** user type (or Internal if using Google Workspace)
   - Fill in the app name (e.g., "Social Counts") and your email
   - Under **Scopes**, add `https://www.googleapis.com/auth/youtube.readonly`
   - Add your email under **Test users** (required while in "Testing" status)
   - Click **Save and Continue** through remaining steps
5. Navigate to **APIs & Services > Credentials**
6. Click **Create Credentials > OAuth client ID**
7. Choose application type: **Web application**
8. Under **Authorized redirect URIs**, add the redirect URL shown in the extension's YouTube API section (it looks like `https://<extension-id>.chromiumapp.org/`)
9. Click **Create** and copy the **Client ID**

#### Using OAuth2 in the Extension

1. Open the Social Counts dashboard
2. In the **YouTube Data API** card, select **Google Sign-In (OAuth2)**
3. Paste the Client ID and click **Save OAuth2 Settings**
4. Click **Sign in with Google** — a Google sign-in window will appear
5. Authorize the extension to view your YouTube data (read-only)
6. The extension will now use your Google account for YouTube lookups

The access token is stored locally and may expire after about an hour. If lookups start failing, click **Sign in with Google** again to refresh it.

### Method 2: API Key

This method uses a server API key. It requires the YouTube Data API v3 to be explicitly enabled.

#### Creating the API Key

1. Go to the [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project (or select an existing one)
3. **Important**: Navigate to **APIs & Services > Library**
4. Search for **YouTube Data API v3** and click **Enable** (this step is required or the key will not work)
5. Navigate to **APIs & Services > Credentials**
6. Click **Create Credentials > API key**
7. Copy the generated key

#### Common Error: "API keys are not supported by this API"

This error means the YouTube Data API v3 is **not enabled** in your Google Cloud project. Go to **APIs & Services > Library**, search for "YouTube Data API v3", and click **Enable**. If you still see this error after enabling, try the OAuth2 method instead.

#### Restricting the API Key (Recommended)

1. On the Credentials page, click your new API key to edit it
2. Under **Application restrictions**, select **HTTP referrers (websites)**
3. Add the referrer pattern: `chrome-extension://*` (or your specific extension ID)
4. Under **API restrictions**, select **Restrict key** and choose **YouTube Data API v3** only
5. Click **Save**

#### Using the Key in the Extension

1. Open the Social Counts dashboard
2. In the **YouTube Data API** card, select **API Key**
3. Paste the key, click **Validate** to confirm it works, then click **Save YouTube API Key**

### Updating Credentials

- **OAuth2**: Click **Sign in with Google** again to get a fresh token
- **API Key**: To regenerate, go to **APIs & Services > Credentials**, click the key, then **Regenerate key**. Update the value in the extension settings.

### Quota

The YouTube Data API v3 free tier provides 10,000 quota units per day. Each channel lookup costs approximately 1 unit (for `channels` endpoint) or 100 units (for `search` fallback), so the free tier supports thousands of lookups per day.

## Setting Up Wikimedia Enterprise API (Optional)

The Wikimedia Enterprise API provides richer Wikipedia article data than the free MediaWiki API, including watchers count and structured metadata. When enabled, the extension tries the Enterprise API first and falls back to the free API automatically if unavailable.

### Creating an Account

1. Go to the [Wikimedia Enterprise Dashboard](https://dashboard.enterprise.wikimedia.com/dashboard)
2. Sign up for an account (the free tier includes 50,000 On-demand requests per month)
3. Note your username (email) and password

### Configuring in the Extension

1. Open the Social Counts dashboard
2. In the **Wikimedia Enterprise API** card, check **Enable Wikimedia Enterprise API**
3. Enter your username (email) and password
4. Click **Save & Validate** — the extension will log in and obtain an access token
5. If validation succeeds, the Enterprise API is active for Wikipedia lookups

### Token Management

- **Access tokens** last 24 hours and are automatically refreshed during processing
- **Refresh tokens** last 90 days (or 90 refreshes); after expiry, the extension re-authenticates using saved credentials
- Click **Refresh Token** to manually obtain a fresh access token at any time
- The token status indicator shows remaining validity and auto-refresh behavior

### Quota

The free tier provides 50,000 On-demand API requests per month, plus 30 full snapshot downloads and 1,500 snapshot chunk downloads. Rate limit: 10 requests per second. Usage can be monitored on the [Enterprise Dashboard](https://dashboard.enterprise.wikimedia.com/dashboard).

## Working with Congress Knowledge (Optional)

Congress Knowledge is a separate app that runs on your own computer. Its update pages list accounts, each with a small form; with this option on, Social Counts reads those accounts and types the results into the page.

### Switching it on

1. Open the Social Counts dashboard and find the **Congress Knowledge** card on the Setup tab
2. Switch on **Work with Congress Knowledge on this computer**
3. If the app does not run at `http://localhost:3210`, type its address and press **Save**. Only `http://localhost` and `http://127.0.0.1` are accepted, with a port if needed
4. Chrome asks for permission to use that address. Allow it. The status line then reads "On. Permission granted for … and the page script is registered."

### Using it

1. Make sure you are logged in to X, Instagram, Facebook, YouTube and LinkedIn in the same Chrome profile
2. In Congress Knowledge, press **Update** for a member, a list or a contact
3. On the update page, press **Start** in the Social Counts bar in the bottom-right corner. **Stop** ends the sitting after the account in hand

Mastodon accounts are read too, through each server's public API. Bluesky, Wikipedia and websites are read by Congress Knowledge itself, so the bar passes them over. A reading for the app uses none of the extension's saved keys, sign-ins, files or collections, and writes nothing to its storage or database.

### Switching it off

Switch the option off on the same card. The page script is removed and Chrome's permission for the address is given back. Removing the permission in Chrome's own extension settings switches the option off too.

### Trying it with the sample page

```bash
python3 -m http.server 3210 --bind 127.0.0.1 --directory sample/ck
```

Then open `http://localhost:3210/social-updates/1/`. The page echoes what Social Counts types into each form. Add `?reject=2` to the address to see how a refusal by the app is reported.

### Running the tests

```bash
node --test tests/*.test.mjs
```

These cover the option's shared code (`lib/ck-bridge.js`) and need no browser. Node 22 or later is assumed.

## Packaging as .crx File

A `.crx` file is a signed, distributable package for the extension.

1. Open `chrome://extensions` with Developer mode enabled
2. Click **Pack extension**
3. For **Extension root directory**, browse to the folder containing `manifest.json`
4. Leave **Private key file** blank for the first packaging (Chrome will generate one)
5. Click **Pack Extension**
6. Chrome creates two files in the parent directory:
   - `social-counts.crx` — the packaged extension
   - `social-counts.pem` — the private key

**Keep the `.pem` file safe.** You need it to issue updates under the same extension ID. If you lose it, Chrome will treat any repackaged version as a different extension.

To install a `.crx` file: drag it onto `chrome://extensions`, or distribute it via enterprise policy (Chrome blocks `.crx` installs from arbitrary sources by default for security).

## Publishing to Chrome Web Store

### Account Setup

1. Go to the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole/)
2. Pay the one-time $5 USD registration fee
3. Verify your developer identity

### Preparing the Package

1. Create a ZIP file of the extension directory (the folder containing `manifest.json`, not the folder above it):
   ```bash
   cd social-counts
   zip -r ../social-counts.zip . -x ".*" -x "__MACOSX/*" -x "*.pem" -x "tests/*" -x "sample/*" -x "RELEASE_NOTES_*" -x "INSTALL.md" -x "README.md" -x "STORE_LISTING.md" -x "PRIVACY_POLICY.md"
   ```
2. The ZIP must not exceed 100 MB

### Submitting

1. In the Developer Dashboard, click **New Item**
2. Upload the ZIP file
3. Fill in the listing details:
   - **Description**: what the extension does
   - **Category**: Productivity or Social & Communication
   - **Screenshots**: at least one 1280x800 or 640x400 screenshot of the dashboard
   - **Icons**: 128x128 PNG (already included in `icons/icon128.png`)
4. Under **Privacy**, declare:
   - Which permissions are used and why
   - That no user data is collected or transmitted (except public API calls)
   - A privacy policy URL (required for extensions that use `cookies` or `tabs` permissions)
5. Click **Submit for Review**

Review typically takes 1-3 business days but can take longer. You will receive an email when the review is complete.

### Privacy Policy Requirement

Because this extension uses the `cookies` and `tabs` permissions, Chrome Web Store requires a privacy policy. The policy should state:

- The extension reads cookies only to check login status; it does not store, transmit, or modify cookies
- Tab access is used to load profile pages in the background; browsing history is not recorded or transmitted
- All data processing happens locally in the browser
- The only external network requests are to public APIs (Bluesky, Mastodon, Wikipedia, YouTube Data API) and website accessibility checks

A ready-to-use privacy policy is included in the repository at `PRIVACY_POLICY.md`. You can host it on GitHub Pages, any static hosting provider, or your organization's website, and use the URL when submitting to the Chrome Web Store.

## Security Notes

- **Read-only operation**: The extension reads data from social media profiles. It never posts, modifies, or deletes anything on any platform.
- **Local processing**: All CSV parsing, result aggregation, and database storage happen entirely within the browser. No data is sent to any server controlled by the extension developer.
- **External API calls**: The only outbound requests are to public APIs (Bluesky at `public.api.bsky.app`, Wikipedia at `en.wikipedia.org`, Wikimedia Enterprise at `auth.enterprise.wikimedia.com` and `api.enterprise.wikimedia.com`, YouTube Data API at `www.googleapis.com`, and the Mastodon server named in each Mastodon row, without cookies), all over HTTPS, and HEAD/GET checks to the websites listed in your CSV (HTTPS unless the CSV gives an `http://` URL). With the optional Congress Knowledge option on, results are also typed into the form of that app's update page on this computer, which the app itself saves; the extension sends no request of its own to it.
- **Credential storage**: Google API keys, OAuth2 tokens, and Wikimedia Enterprise credentials are stored in `chrome.storage.local`, which is isolated per-extension but stored unencrypted in your Chrome profile folder. Anyone with access to your computer account could read them, so use an Enterprise account used only for this tool. Bluesky needs no credentials; any saved by versions before 1.6.2 are deleted on update. YouTube OAuth2 tokens are short-lived (typically 1 hour) and grant read-only access. Wikimedia Enterprise access tokens last 24 hours and refresh tokens last 90 days.
- **Content Security Policy**: The manifest enforces a strict CSP that blocks inline scripts and restricts script sources to the extension's own files.
- **Input validation**: CSV files are validated for required headers before processing. Full profile URLs in the CSV are opened only if they use `https` and belong to that row's platform domain. Website checks refuse private and local-network addresses and are sent without cookies. API responses are checked for expected structure before use. Imported database files are limited to 50 MB and their fields are coerced to plain text.
- **Message isolation**: The background service worker accepts commands only from the extension's own pages (dashboard and popup), never from the content script that runs on social media sites. The one exception is the optional Congress Knowledge page script: it may ask for one reading at a time, and only from a top-level tab on the exact local address saved in the option (port included), on an update page, while the option is on. Those values are checked on what Chrome fills in for each message, never on the message itself.
- **Congress Knowledge option**: Off by default. Its local-address permission is optional and requested only when switched on. Its page script reads only the page's `data-ck-*` attributes and whether a form shows a `role="alert"` element, builds its bar with `textContent` in a closed shadow root, acts only on real clicks, never runs anything from the page, and types results only into that page's own forms.
- **Export safety**: CSV exports neutralize spreadsheet formula injection, and export filenames are sanitized.
- **No remote code execution**: The extension loads no external scripts. All code runs from bundled files reviewed at install time.
- **OAuth2 sign-in**: The `identity` permission is used only for the optional Google OAuth2 sign-in flow for YouTube Data API access. It is not used for any other purpose and is never invoked unless the user explicitly initiates sign-in. Each sign-in uses a random `state` value that is verified on return to block forged responses.
- **Database isolation**: IndexedDB databases are scoped to the extension's origin and inaccessible to web pages or other extensions.

## Updating an Existing Installation

### Unpacked (Development)

1. Pull or copy the updated source files into the same directory
2. Go to `chrome://extensions`
3. Click the reload icon on the Social Counts card
4. The extension will restart with the new code. Settings and databases are preserved.

### Packed (.crx)

1. Package the new version using the same `.pem` file (this preserves the extension ID)
2. Drag the new `.crx` onto `chrome://extensions`
3. Chrome will prompt to update the existing installation

### Chrome Web Store

1. Increment the `version` in `manifest.json`
2. Create a new ZIP and upload it in the Developer Dashboard
3. Submit for review. Once approved, Chrome auto-updates all installed copies.
