# Social Counts

A Google Chrome extension that obtains follower counts, last-updated dates, and status information for social media accounts listed in a CSV file.

## Supported Platforms

| Platform | Data Collected | Method |
|----------|---------------|--------|
| X / Twitter | Followers, last post date, account status | DOM scraping |
| Instagram | Followers, privacy status | DOM scraping |
| Facebook | Followers / likes | DOM scraping |
| YouTube | Subscribers, last upload | DOM scraping or YouTube Data API v3 (API key / OAuth2) |
| LinkedIn | Followers | DOM scraping |
| Bluesky | Followers, following, posts | AT Protocol API |
| Mastodon | Followers, following, posts, last posted | Public API |
| Wikipedia | Page existence, last revision, watchers | MediaWiki API or Wikimedia Enterprise API |
| Website | Accessibility (reachable or not) | HTTP HEAD request |

## Installation

### From Source (Developer Mode)

1. **Download** this repository:
   - Click the green **Code** button on GitHub, then **Download ZIP**, and extract it
   - Or clone with git:
     ```bash
     git clone https://github.com/privaterra/social-counts.git
     ```

2. **Open Chrome** and go to `chrome://extensions/`

3. **Enable Developer Mode** using the toggle in the top-right corner

4. **Click "Load unpacked"** and select the `social-counts` folder (the one containing `manifest.json`)

5. The **SC** icon will appear in your Chrome toolbar. If you don't see it, click the puzzle-piece icon in the toolbar and pin "Social Counts".

### Verify Installation

After loading the extension:
- Click the **SC** icon in the toolbar to open the popup with quick controls
- Click **Open Dashboard** in the popup (or navigate to the extension's dashboard page) to see the welcome screen
- Click **Get Started** to see the options panel

## Usage

### 1. Extension Popup
Click the **SC** icon in the toolbar to open a compact popup with:
- **Stop** — Halt processing in progress and optionally save resume state
- **Save** — Download the latest results CSV at any time
- **Resume** — Pick up where you left off from a previous run
- **Open Dashboard** — Navigate to the full options & processing dashboard

### 2. Welcome Screen
Open the dashboard and click **Get Started** to continue.

### 3. Options Screen

**Login Status** — Shows whether you're currently logged into each social media platform in Chrome. This is informational; you need to be logged in for the scraping to access profile pages that require authentication.

**Bluesky** — No setup needed. Lookups use Bluesky's public API, which doesn't require an account; the Login Status grid shows "Public API".

**Mastodon** — No setup needed. Each account is looked up on its own server through Mastodon's public API, with no account and no tab; the Login Status grid shows "Public API".

**YouTube Data API** — Optional. Provides faster, more reliable YouTube subscriber lookups than tab-based scraping. Two authentication methods are available: **Google Sign-In (OAuth2)** (recommended) and **API Key**. See [INSTALL.md](INSTALL.md) for full setup instructions.

**Wikimedia Enterprise API** — Optional. Uses the [Wikimedia Enterprise API](https://enterprise.wikimedia.com/docs/) for Wikipedia lookups, providing watchers count and richer article metadata. Requires a Wikimedia Enterprise account ([dashboard.enterprise.wikimedia.com](https://dashboard.enterprise.wikimedia.com/dashboard)). When enabled, the extension authenticates with your credentials, obtains a 24-hour access token (with a 90-day refresh token), and auto-refreshes tokens as needed during processing. Falls back to the free MediaWiki API automatically if the Enterprise API is unavailable. Free tier includes 50,000 requests/month.

**Congress Knowledge** — Optional, off by default. Lets Social Counts fill in an update page of the Congress Knowledge app running on this computer. See [Working with Congress Knowledge](#working-with-congress-knowledge).

**Rate Limiting** — Configurable per-platform delays between requests. Delays auto-increase when rate limiting is detected during processing. Each platform has an independent delay setting (e.g., 6s for X, 10s for LinkedIn, 1s for the Bluesky and Mastodon APIs).

**Resume** — When enabled, processing progress is saved after each entry so you can resume where you left off if stopped or interrupted.

**Log File** — Enable verbose logging to capture detailed processing information for troubleshooting. Set a custom filename; the log auto-downloads when processing completes.

**Database** — Optionally save results to a named database (IndexedDB). Create, rename, or delete databases from the Database tab. Each processing run is recorded with timestamps and summary statistics. Databases can be exported as JSON, CSV, or SQL, and imported from JSON or CSV.

**Input File** — Click **Choose File** to select your CSV. Click **Check** to validate it. If valid, the button turns green and **Start Processing** appears. Under the file chooser, **This file comes from Congress Knowledge** is ticked by itself for a file Congress Knowledge exported; see [A file from Congress Knowledge](#a-file-from-congress-knowledge).

**Output File** — Set the filename for the downloaded results CSV.

### 4. Processing
Click **Start Processing** to begin. The extension visits each account's profile page and extracts data. The progress panel shows:
- Completion percentage and progress bar
- Estimated time remaining in days/hours/minutes format
- A live log with status icons for each entry (checkmark for success, error icon, skip icon, warning, etc.)
- **Download Partial** to save results so far
- **Stop Processing** to halt and optionally save resume state
- **Download Log** (when logging is enabled)

### 5. Results
When finished, view the results table and click **Download CSV** to save.

### 6. Database
The **Database** tab lets you manage named databases where results are stored across runs:
- Create, rename, and delete databases
- Set a default database for automatic storage during processing
- View entry counts and run history
- Export a database as **JSON**, **CSV**, or **SQL**
- **Import** a JSON or CSV file into a new or existing database:
  - **JSON** — the database JSON export; restores entries and run history
  - **CSV** — the database CSV export (keeps first-seen followers and dates) or the results output CSV. Must include `Member`, `Platform`, and `Username` columns
  - Entries already in the target database with the same platform and username are replaced; others are kept. Files larger than 50 MB are rejected

Entries are keyed by collection, platform, and username. Repeated runs update existing entries and track the first-seen follower count for growth comparison.

### 7. Report
The **Report** tab shows a summary of the most recent processing run:
- Success, error, skipped, and not-obtained counts
- Elapsed time and overall success rate
- A table of all entries that were not successfully processed, with status and error details
- **Download Issues CSV** to get a re-run file containing only the failed/skipped entries

### 8. Statistics
The **Statistics** tab provides analytics from the most recent run:
- **Platform stats table** — per-platform breakdown of items processed, OK/error/skipped counts, timing, and success percentages
- **Top 10 by follower count** — filterable by platform and chamber (Senator / Representative / All)
- **Top 10 by growth** — percentage change from first-seen follower count (requires a database with prior runs)
- **Save Statistics Report** — download the full statistics as a text file

## CSV Format

### Input File

The input CSV must have these three headers (case-insensitive):

```csv
Member,Platform,Username
Sen. Bernie Sanders (I-VT),X,@SenSanders
Rep. Alexandria Ocasio-Cortez (D-NY-14),instagram,@aoc
Sen. Bernie Sanders (I-VT),bluesky,@sanders.senate.gov
Sen. Ted Cruz (R-TX),facebook,https://www.facebook.com/SenatorTedCruz
Rep. Emilia Sykes (D-OH-13),Youtube,repemiliasykes
Sen. Lisa Murkowski (R-AK),wikipedia,https://en.wikipedia.org/wiki/Lisa_Murkowski
Del. Eleanor Holmes Norton (D-DC-01),website,https://norton.house.gov
```

- **Username** can be a handle (`@SenSanders`), a bare name (`repemiliasykes`), or a full URL (`https://www.facebook.com/SenatorTedCruz`)
- **Full URLs** for scraped platforms (X, Instagram, Facebook, YouTube, LinkedIn) must use `https` and point to that platform's own domain (e.g. `facebook.com` for a Facebook row). Other URLs are rejected with status `Invalid URL` and are not opened
- **Website** rows can be any public site; local-network and private addresses (`localhost`, `192.168.x.x`, etc.) are refused
- **Mastodon** rows name the account and its server (its *instance*) in one of three forms: `@user@instance`, `user@instance`, or the profile link `https://instance/@user` (for example `@repthompson@mastodon.social`). A name without its server (`@repthompson`) gets status `Invalid Handle`. A link must be plain `https` with a domain name (no IP address, no port, no `localhost`) and the path `/@user` and nothing more; anything else gets `Invalid URL`. Neither is counted toward rate limiting
- **Platform** values (any letter case): `X`, `twitter`, `instagram`, `facebook`, `youtube`, `linkedin`, `bluesky`, `wikipedia`, `website`, `mastodon`
- A sample file is included at `sample/sample-input.csv`

### A file from Congress Knowledge

Congress Knowledge (in **Settings › Utilities**) exports its social media accounts as a CSV file for Social Counts, named `<Congress>-social-media-list-<yyyy>_<mm>_<dd>_<n>.csv`, where `<n>` counts that day's exports from 1: for example `120-social-media-list-2026_12_06_1.csv`. It has the three headings above; Member cells are written the Capitol Hill way (`Rep. First Last (D-OR-03)`, `Sen. First Last (R-OR)`) or as a contact's name, and Mastodon accounts as `user@instance`.

Under the file chooser, **This file comes from Congress Knowledge** is ticked by itself when the chosen file is named that way. You can untick it, or tick it by hand for a file with another name. While it is ticked:

- **Check** also warns, by row number (the heading is row 1), when the headings are not exactly `Member`, `Platform`, `Username`, when a Platform is not one Social Counts reads, or when a Member cell starts like the Capitol Hill form but does not fit it. These are warnings only: the run can still start.
- The **output file name** starts as the input's name with `-counts` added, for example `120-social-media-list-2026_12_06_1-counts.csv`. You can change it; the saved default output name stays as it is.
- The output file keeps its eight headings, the layout Congress Knowledge's **Congressional social media** import reads, so the results file goes straight back in.
- Every row is read, Bluesky, Wikipedia, websites and Mastodon included.
- Social Counts recommends a collection named after the Congress, such as `120-social-media-list`, so each Congress builds up its own history. Press **Use it** to create (if needed) and choose it; nothing is chosen for you.
- The Report tab and the log say `Source: Congress Knowledge export` and the file name.
- A stopped run keeps the option: resuming it ticks the box again.

Nothing is sent to Congress Knowledge: the results reach it only when you bring the results file in there yourself. With the box unticked, everything works as before. A sample export is included at `sample/120-social-media-list-2026_12_06_1.csv`.

### Output File

```csv
Member,Platform,Username,Followers,Last Updated,Status,Process Status,Checked At
```

`Process Status` is one of `ok`, `error`, `not_obtained` (page loaded but no data was visible, e.g. a private or personal profile), or `skipped` (platform rate-limited).

Cells that would be interpreted as spreadsheet formulas (starting with `=`, `+`, or similar) are prefixed with `'` so Excel and Google Sheets treat them as text. `@handles`, Mastodon handles (`@user@instance`) and negative numbers are left unchanged, so every Username is written back exactly as it came in.

## Project Structure

```
social-counts/
├── manifest.json              # Chrome extension manifest (v3)
├── popup/
│   ├── popup.html             # Extension popup UI (stop/save/resume)
│   ├── popup.css              # Popup styles
│   └── popup.js               # Popup logic
├── dashboard/
│   ├── dashboard.html         # Full-page dashboard UI
│   ├── dashboard.css          # Styles
│   └── dashboard.js           # Dashboard logic (ES module)
├── background/
│   └── service-worker.js      # Background processing, API calls, tab management
├── content/
│   ├── scraper.js             # Content script for DOM scraping
│   └── ck-bridge.js           # Congress Knowledge update-page script (registered only while the option is on)
├── lib/
│   ├── ck-bridge.js           # Congress Knowledge option: address check, permission, page values, registration
│   ├── ck-file.js             # "This file comes from Congress Knowledge": file name, output name, collection, checks
│   ├── csv.js                 # CSV parsing, validation & generation
│   ├── hosts.js               # Refuses private and local-network host names
│   ├── mastodon.js            # Mastodon handles and the public account lookup
│   ├── database.js            # IndexedDB wrapper (collections, entries, runs, import/export)
│   ├── storage.js             # Chrome storage helpers
│   ├── youtube-api.js         # YouTube Data API v3 (API key & OAuth2 auth)
│   └── wikimedia-enterprise.js # Wikimedia Enterprise API client (login, token refresh, article lookup)
├── icons/                     # Extension icons (16, 48, 128px)
├── sample/
│   ├── sample-input.csv       # Example input file
│   ├── 120-social-media-list-2026_12_06_1.csv  # Example file as Congress Knowledge exports it
│   └── ck/                    # Sample Congress Knowledge update page for trying the option
├── tests/                     # Node tests (node --test tests/*.test.mjs)
├── INSTALL.md                 # Installation, packaging & YouTube API setup guide
├── STORE_LISTING.md           # Chrome Web Store submission details
└── PRIVACY_POLICY.md          # Privacy policy for Chrome Web Store
```

## How It Works

- **Scraping platforms** (X, Instagram, Facebook, YouTube, LinkedIn): The extension opens each profile in a background tab, injects a content script to extract data from the DOM, then closes the tab. Per-platform throttle delays are applied between requests, and delays auto-increase when rate limiting is detected.
- **YouTube Data API**: When an API key or OAuth2 token is configured, YouTube lookups use the Data API v3 instead of tab scraping — faster and more reliable.
- **Bluesky**: Uses the public AT Protocol API (`app.bsky.actor.getProfile`) — no tab needed.
- **Mastodon**: Makes one request to the account's own server, `https://<instance>/api/v1/accounts/lookup?acct=<user>`, with no cookies, no redirects followed and a 20-second limit — no tab, no login, and no extra permission, because Mastodon's API answers any origin. It writes followers, following, posts and the day of the latest post, with status `Active`, `Suspended`, `Limited`, `Moved` or `Account Not Found`. A server that refuses public lookups (or does not answer in 20 seconds) gives `Error` with "This Mastodon server does not allow public lookups."; a server that is limiting requests (HTTP 429) gives `Error`, counted toward rate limiting. For a moved account, the log names the new handle; the results never do.
- **Wikipedia**: Uses the MediaWiki API (or optionally the Wikimedia Enterprise API for richer data including watchers count) to check page existence and last revision timestamp — no tab needed.
- **Website**: Performs an HTTP request (without cookies) to check accessibility — no tab needed. Private and local-network addresses are refused.

Processing progress is saved after each entry when resume is enabled, allowing you to stop and continue later. Results can optionally be stored in a named IndexedDB database for persistence across runs and export. The extension popup provides quick access to stop, save, and resume controls without opening the full dashboard.

## Working with Congress Knowledge

Congress Knowledge is a separate app that runs on your own computer (by default at `http://localhost:3210`). It can make an **update page** that lists accounts, each with a small form. With this option on, Social Counts reads those accounts and types the results into the page for you.

1. In the Social Counts dashboard, under **Setup › Congress Knowledge**, switch on **Work with Congress Knowledge on this computer**. Change the address if the app runs elsewhere (it must be `http://localhost` or `http://127.0.0.1`, with a port if needed) and press **Save**.
2. Chrome asks for permission to use that local address. Allow it.
3. In Congress Knowledge, press **Update** for a member, a list or a contact.
4. On the update page that opens, a **Social Counts** bar appears in the bottom-right corner. Press **Start**. Social Counts reads the listed accounts one at a time, at the pace the page sets, types each result into that account's form and presses its Save button. **Stop** ends the sitting after the account in hand.

Things to know:
- Be logged in to X, Instagram, Facebook, YouTube and LinkedIn in the same Chrome profile; otherwise those accounts come back with no figures.
- Mastodon accounts are read too, through each server's public API as in a CSV run (no tab), at the page's pace. The new handle of a moved account is never typed into the page.
- Bluesky, Wikipedia and websites are read by Congress Knowledge itself, so the bar passes them over.
- Such a run uses none of this extension's saved keys, sign-ins, files or collections, writes nothing to its storage or database, downloads nothing, and sends nothing anywhere except into the form on the local page.
- If four readings of one platform fail in a row, the rest of that platform's accounts are left as they are for that sitting.
- If Social Counts is busy with a CSV run of its own, the bar says so; start again when it has finished.
- Switching the option off removes the page script and gives the local-address permission back.

To try it without the app, serve the sample page and open `http://localhost:3210/social-updates/1/`:

```bash
python3 -m http.server 3210 --bind 127.0.0.1 --directory sample/ck
```

## Permissions

| Permission | Why It's Needed |
|-----------|----------------|
| `storage` | Save settings, default filenames, YouTube API credentials, Wikimedia Enterprise credentials, and resume state |
| `cookies` | Detect whether you're logged into each platform |
| `tabs` | Open social media profile pages in background tabs for scraping |
| `scripting` | Scroll X profile tabs the extension opened; register the Congress Knowledge page script while that option is on |
| `downloads` | Save output files (CSV results, database exports, log files) |
| `identity` | (Optional) Initiate Google OAuth2 sign-in for YouTube Data API access |
| `http://localhost/*`, `http://127.0.0.1/*` (optional) | Requested only when you switch on the Congress Knowledge option, for the one local address you enter; given back when you switch it off |

## Troubleshooting

- **"Not Logged In" for a platform** — Open that platform in a Chrome tab and log in, then click Refresh Status.
- **Scraping returns "N/A"** — Social media sites frequently change their HTML. The selectors may need updating if a platform redesigns their profile pages.
- **Extension icon missing** — Click the puzzle-piece icon in Chrome's toolbar and pin "Social Counts".
- **Rate limited / skipped entries** — Enable rate limiting in settings and increase the delay for the affected platform. Skipped entries can be retried via the resume feature.
- **YouTube API key error "API keys are not supported"** — The YouTube Data API v3 is not enabled in your Google Cloud project. Enable it under APIs & Services > Library, or switch to the OAuth2 method instead. See [INSTALL.md](INSTALL.md) for details.
- **Need more detail on what happened** — Enable the **Log File** option before processing. The verbose log captures every request, response, timing detail, and error for troubleshooting.
- **"Not Obtained" on Facebook or Instagram** — Usually a personal Facebook profile (not a public Page) or a private Instagram account. These don't show follower counts to other users, so retrying won't help; use the member's official Page or public account instead.
- **"Invalid URL" status** — The Username is a full URL that isn't `https` or doesn't belong to that row's platform (for website rows: a malformed address). Fix the URL or use a plain handle.
- **Website rows show "Unreachable" / Not Obtained** — The site didn't respond (down, moved, or the domain no longer exists). These rows are listed in the Report tab's issues CSV so you can re-check them later; they don't count toward rate limiting. "Blocked (private address)" means the URL points at a local-network address, which the extension never contacts.
- **Import says "Missing required column"** — The CSV needs `Member`, `Platform`, and `Username` headers (any letter case).
- **Mastodon row shows "Invalid Handle"** — The Username has no server. Write it as `@user@instance`, `user@instance` or `https://instance/@user`.
- **Mastodon row shows "Error"** — The server does not allow lookups without a login, did not answer in 20 seconds, or is limiting requests. The log (when enabled) names which.
- **Wikipedia rows show "Rate Limited"** — Wikipedia refused requests because too many arrived too quickly. Each refused lookup is retried once; after 4 in a row the remaining Wikipedia rows are skipped. Keep rate limiting on (or raise the Wikipedia delay), wait a few minutes, then resume or re-run the issues CSV from the Report tab.

## Release Notes

### 1.8.0
- **New: Mastodon.** A row whose Platform is `mastodon` gets its followers, following, posts and the day of the latest post through the account's own server's public API, with no tab, no login and no new permission. The Username can be `@user@instance`, `user@instance` or `https://instance/@user`, and is written back unchanged. Statuses: `Active`, `Suspended`, `Limited`, `Moved` (the new handle is in the log only), `Account Not Found`, or `Error` when a server refuses public lookups, does not answer in 20 seconds or is limiting requests. A name without its server is `Invalid Handle`; a link that is not plain `https://domain/@user` is `Invalid URL`. See [CSV Format](#input-file).
  - Login Status shows Mastodon as "Public API"; Rate Limiting has a "Mastodon (API)" delay (default 1 s); Statistics and the Report list Mastodon.
  - The Congress Knowledge option reads Mastodon accounts on update pages too (contract still version 1).
  - Mastodon handles (`@user@instance`) are no longer prefixed with `'` in the results file.
- **New: "This file comes from Congress Knowledge"** under Input File. Ticked by itself for a file named as Congress Knowledge names its export (`120-social-media-list-2026_12_06_1.csv`). Check then warns on headings, platforms and Member cells that do not fit the export, the output name gets `-counts` added, a collection named after the Congress is recommended, and the Report and log name the source. The option is kept on resume, and nothing is sent to Congress Knowledge. See [A file from Congress Knowledge](#a-file-from-congress-knowledge).
- Unticked, and for files without Mastodon rows, everything works as in 1.7.0.
- More Node tests: Mastodon handles and answers, the Congress Knowledge file checks, and the formula guard.

### 1.7.0
- **New: Congress Knowledge option** (off by default). Reads the accounts listed on an update page of the Congress Knowledge app on this computer and types each result into that page's form, after you press **Start** in the Social Counts bar on the page. See [Working with Congress Knowledge](#working-with-congress-knowledge).
  - Asks for permission for the one local address you enter (`http://localhost` or `http://127.0.0.1`) only when you switch it on, and gives it back when you switch it off. Someone who never uses the option is asked for nothing new.
  - Only the extension's own script, on an update page at that address, can ask for a reading; every other page is still refused.
  - Uses none of the saved keys, sign-ins, files or collections, and stores, downloads and sends nothing else.
- Node tests for the option's shared code: `node --test tests/*.test.mjs`

### 1.6.4
- **Fixed:** unreachable websites were counted as successful. They now show **Unreachable** with Process Status **not_obtained**, so they appear in the Report tab's issues list and the re-run CSV, without triggering rate-limit detection. Runs from earlier versions may include `ok` website rows whose Status reads "Unreachable".
- **Fixed:** invalid or blocked website URLs ("Invalid URL", "Invalid URL scheme", "Blocked (private address)") were counted as successful. They now count as input errors, which don't affect rate-limit detection.
- **Fixed:** a reachable site could be reported as `HTTP 0` when the first check failed but the fallback succeeded; it now reads **Accessible**
- **Fixed:** a database created with **Create New** on the Database tab now appears in the **Import into** list straight away

### 1.6.3
- **Fixed:** Wikipedia lookups that the API refused (for example `HTTP 429`, "too many requests") were counted as successful. They now count as errors with status **Rate Limited** (or `HTTP <code>`), so they appear in the Report tab's issues list and trigger the usual rate-limit backoff. Runs from earlier versions may have hidden such rows; check the Status column for `HTTP 429`.
- A refused Wikipedia lookup is retried once, after the wait Wikipedia asks for (up to 10 seconds)
- Wikipedia requests now identify the extension (`Api-User-Agent: SocialCounts/<version>`), as Wikimedia asks of browser-based tools
- Wider dashboard layout: the results and statistics tables fit without scrolling sideways, words no longer break mid-word, and follower counts in the results table show thousands separators (downloaded CSVs are unchanged)

### 1.6.2
- Removed the Bluesky credentials card. The handle and app password it saved were never used, since Bluesky lookups go through the public API, which needs no login
- Any Bluesky handle and app password saved by an earlier version are deleted when the extension updates
- Fixed the Wikimedia Enterprise badge in Login Status getting stuck on "Checking..." after **Refresh Status**

### 1.6.1
- Removed the unused `https://bsky.app/*` host permission. Bluesky lookups use only `public.api.bsky.app`, which is unchanged
- Store listing updated for Chrome Web Store submission

### 1.6.0
- **Database import** — Import JSON or CSV files into a database from the Database tab
- **Security hardening**
  - Profile URLs in the input CSV are restricted to each platform's own `https` domain
  - Website checks refuse private and local-network addresses and send no cookies
  - The background worker accepts commands only from the extension's own pages
  - Exported CSVs are protected against spreadsheet formula injection
  - Google sign-in now uses an anti-forgery `state` check
  - Fixed escaping of quotes in dropdown values built from CSV data
- **Docs** — Corrected the claim that `chrome.storage.local` is encrypted at rest (it is not)

### 1.5.0
- Optional Wikimedia Enterprise API for Wikipedia lookups, with automatic token refresh and fallback to the free API

## License

See [LICENSE](LICENSE) for details.
