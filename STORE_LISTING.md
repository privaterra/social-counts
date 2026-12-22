# Chrome Web Store Listing — Submission Reference

Everything needed to submit Social Counts v1.8.0 in the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole/). Each section below matches a dashboard tab; copy the text into the matching field.

Last reviewed for submission: 2026-12-07 (v1.8.0).

What changed for the store since v1.7.0: Mastodon in the description, single-purpose text, host-permission notes, data usage and reviewer test CSV; the "This file comes from Congress Knowledge" option in the description. No permission changed: the manifest differs from v1.7.0 only in its version.

---

## Pre-submission Checklist

- [x] Publish the privacy policy at a public URL: the repository was made public on 2026-12-02, and the policy loads for visitors who aren't signed in (see [Privacy policy URL](#privacy-policy-url))
- [x] Give the privacy policy a public contact: its Contact section points to this repository's issues, which anyone can now read (opening one needs a free GitHub account)
- [x] Privacy policy lists the Mastodon server named in a row as a network destination (updated 2026-12-07; live at the public URL, checked signed out)
- [x] Remove the unused `https://bsky.app/*` host permission (done in 1.6.1; the extension only calls `public.api.bsky.app`)
- [x] Tag `v1.8.0` and create its GitHub release (published 2026-12-07 on `cf5265a`)
- [x] Build the ZIP from the release tag: `social-counts-v1.8.0.zip` on the release (62,023 bytes, SHA-256 `83bf85382e9a5087f69ed275b72108c8330011e447b8f95f7bf2920559aa1703`) is the file to upload. Its unzipped copy was loaded in Chrome and passed the Mastodon checks
- [ ] Run the manual checks in Chrome:
  - [ ] a run across every platform, signed in to each
  - [ ] database import
  - [ ] YouTube Google sign-in
  - [ ] Wikimedia Enterprise login
  - [ ] an exported CSV opened in Excel or Sheets
  - [ ] Congress Knowledge: switching on shows Chrome's permission prompt once; switching off removes the page script and the permission (`chrome://extensions` › Details › Site access)
  - [ ] Congress Knowledge: a sitting with Congress Knowledge itself, signed in to the platforms
  - [ ] Congress Knowledge: the update tab left in the background for ten minutes keeps its pace
  - [ ] Mastodon: a CSV with Mastodon rows gives counts with no permission prompt (passed in headless Chrome on 2026-12-07; repeat in your own Chrome)
  - [ ] Mastodon: an update page of Congress Knowledge itself with a Mastodon account
  - [ ] A file exported by Congress Knowledge: the box ticks itself, and the `-counts.csv` results file is accepted by Congress Knowledge's **Congressional social media** import
- [x] Screenshots 1, 2, 3 and 5 at 1280x800 (see [Graphics](#graphics)): retaken on 2026-12-07 from the unzipped v1.8.0 release package. The header badge reads v1.8.0, and the demo data includes Mastodon (`@repthompson@mastodon.social`, shown in shot 1's results and shot 3's platform table)
- [ ] Screenshot 4 (the Congress Knowledge update page): needs the real app on your computer

---

## Store Listing Tab

### Name
Social Counts

### Summary (132 characters max)
Track follower counts and status for social media accounts. Import a CSV, get results for X, Instagram, YouTube, Bluesky & more.

(128 characters)

### Description

Social Counts reads a list of social media accounts from a CSV file and gathers key metrics for each one — follower counts, last activity dates, and account status — across 9 platforms.

SUPPORTED PLATFORMS
- X / Twitter — follower count, last post date, account status
- Instagram — follower count, privacy status
- Facebook — follower and like counts
- YouTube — subscriber count (via page or the optional YouTube Data API with an API key or Google sign-in)
- LinkedIn — follower count
- Bluesky — followers, following, post count (via the public AT Protocol API)
- Mastodon — followers, following, post count, last post date (via each server's public API)
- Wikipedia — page existence, last revision date, and watchers count (with the optional Wikimedia Enterprise API)
- Websites — reachability check

HOW IT WORKS
1. Click the Social Counts icon in the toolbar, then Open Dashboard
2. Choose a CSV file with Member, Platform, and Username columns
3. Click Check to validate it, then Start Processing
4. View the results table and download it as a CSV

DATABASE
- Create named databases that keep results across runs
- See which accounts were already tracked and how follower counts changed since the first lookup
- Create, rename, set a default, or delete databases
- Export any database as JSON, CSV, or SQL
- Import a JSON or CSV export to restore or merge a database

REPORTS
- Summary of the last run: successes, errors, skipped, and not-obtained
- Issues table with the error for each failed entry
- Download a CSV of only the failed entries to re-run them

STATISTICS
- Per-platform table: item count, time taken, success/error/skip rates
- Top 10 by follower count, filterable by platform and chamber (Senate/House)
- Top 10 by growth percentage when a database has more than one run
- Save the statistics as a text report

YOUTUBE DATA API (OPTIONAL)
- Sign in with Google (OAuth2, read-only) or use your own API key
- Faster and more reliable than reading YouTube pages
- Clear guidance when your Google Cloud project isn't set up correctly

WIKIMEDIA ENTERPRISE API (OPTIONAL)
- Wikipedia lookups with watchers count and richer article data
- Tokens refresh automatically
- Falls back to the free MediaWiki API when the Enterprise API is unavailable
- Uses your own Wikimedia Enterprise account (free tier: 50,000 requests per month)

PROCESSING
- Live progress bar with estimated time remaining
- Per-platform delays that increase automatically when a site starts rate-limiting
- Stop and resume at any point; download partial results mid-run
- Optional detailed log file for troubleshooting

QUICK ACCESS POPUP
- Stop, Save, and Resume controls without opening the dashboard
- Shows whether processing is running

CONGRESS KNOWLEDGE (OPTIONAL, OFF BY DEFAULT)
- Fills in the update pages of the Congress Knowledge app running on your own computer
- Press Start on the page: Social Counts reads the listed accounts one at a time and types each result into the page's own form
- Asks for permission for that one local address only when you switch the option on, and gives it back when you switch it off
- Recognizes a CSV file exported by Congress Knowledge: checks it against what the export promises, names the results file so it can go straight back in, and suggests a collection for each Congress. Nothing is sent to the app

PRIVACY & SECURITY
- No account with the developer, no analytics, no tracking
- Your CSVs, results, and databases stay in your browser
- The extension contacts only the social media sites and public APIs needed for each lookup, plus the websites listed in your CSV (and, if you switch the option on, the Congress Knowledge app on your own computer)
- Profile links in a CSV are opened only on the matching platform's own site, and website checks never reach your local network

Built for researchers, advocacy organizations, congressional offices, and anyone who tracks social media presence across many accounts and platforms.

See the privacy policy for full details.

### Category
**Tools** (the store allows one category)

Alternatives if preferred: Workflow & Planning, or Social Media & Networking.

### Language
English

---

## Graphics

### Store icon (128x128 PNG, required)
`icons/icon128.png`

### Screenshots (1280x800 or 640x400, at least 1, up to 5)

Plan checked against the v1.8.0 dashboard on 2026-12-07.

#### Set up before capturing

1. **Clean Chrome profile.** Load the release ZIP (unzipped) with **Load unpacked**, so no personal extensions, bookmarks or history show.
2. **Sign in** to X, Instagram, Facebook, YouTube and LinkedIn in that profile. Otherwise the top of the Setup tab is a column of red "Not Logged In" badges, and scraped rows come back "Not Obtained".
3. **Leave Wikimedia Enterprise disabled.** When it's enabled, its card shows your account email.
4. **Demo CSV, about 12–15 rows:**
   - Public officials' official accounts across all platforms, Mastodon included; extend `sample/sample-input.csv`, which has a Mastodon row (`@repthompson@mastodon.social`).
   - Avoid personal Facebook profiles and private Instagram accounts; they return "Not Obtained".
   - Long member names may wrap onto two lines in the results table; shorter ones look tidier.
5. **Leave Rate Limiting on** (the defaults). Wikipedia throttles bursts of requests. Rows it refuses show **Rate Limited** with Process Status `error`, and after 4 in a row the remaining Wikipedia rows are skipped.
   - If that happens, wait a few minutes and resume, so the screenshots show a clean run.
6. **Create a database** (e.g. "119th Congress"), select it on the Setup tab, then run the CSV so the Database tab has entries and a run.
7. **For the Congress Knowledge shot:**
   - Start Congress Knowledge itself. Don't use `sample/ck`: its banner says it isn't the real app.
   - In Social Counts, switch on the option and allow Chrome's permission for the app's address.
   - In the app, press **Update** for a **member or a list of members**, not a contact: contacts can be private people.

#### How to capture at exactly 1280x800

At 100% the dashboard's 13px table text is hard to read in the store's thumbnails. Capture at **125% zoom**, where the content fills the frame and every table fits without scrolling sideways:

1. Open DevTools (`F12`), then turn on the device toolbar (`Ctrl+Shift+M` / `Cmd+Shift+M`).
2. Choose **Responsive** and set **1024 × 640** with a device pixel ratio of **1.25** (add it under the toolbar's ⋮ menu → *Add device pixel ratio* if it isn't shown).
3. Scroll to the framing below, then open the command menu (`Ctrl+Shift+P` / `Cmd+Shift+P`) and run **Capture screenshot**. The PNG is exactly 1280x800, with no browser chrome.

#### Shots, in order

The first screenshot is the one the store shows largest, so lead with results.

| # | Screen | Framing | What it shows |
|---|---|---|---|
| 1 | **Setup → Processing Status + Results** (after a run) | Scroll so the "Processing Status" card (100%, "Done", green log lines) is at the top, with the first rows of the Results table below it | The core job: a CSV turned into follower counts across platforms |
| 2 | **Setup → Processing Status, mid-run** | Start a run and capture at roughly 40–60%, with the progress bar, ETA and several platforms in the log | Live progress, ETA and per-entry status |
| 3 | **Statistics tab** | Top of the tab: Platform Statistics table, plus the start of Top 10 Rankings | Per-platform success rates and rankings |
| 4 | **Congress Knowledge update page, mid-sitting** | The app's update page with the device toolbar set as above. Press **Start** in the Social Counts bar and capture after 2–3 accounts have saved: the bar at the bottom right reads "Reading 3 of 12 · instagram" with **Stop**, saved accounts above it, and the next ones still waiting. Scroll so the bar doesn't cover an account being shown | The optional Congress Knowledge option: Social Counts filling in the app's own forms on your computer |
| 5 | **Database tab** | The demo database selected, so entry and run counts show, with the Import Database card below | Tracking results over time; import and export |

Alternate (the store allows only 5): **Setup → Login Status**, the top of the Setup tab with every badge green and Bluesky and Mastodon showing "Public API". Use it instead of shot 4 if you'd rather not show the Congress Knowledge option, which most users won't have.

Not worth a slot:
- The welcome screen: it's a logo and one button.
- The toolbar popup: 360 px wide, so it would need pasting onto a 1280x800 background. It's better saved for a promo tile.
- The Top 10 *growth* table: it stays empty until a database has runs on different days with changed counts.

#### Final check for every image

- No API key, password, email address or personal account visible
- Only public officials' official accounts in the data
- On the Congress Knowledge shot: no contact, note or other private record from the app, and no user name or email in the app's own header or menus
- 1280x800 (or 640x400), PNG or JPEG
- Versions shown match the submission (the header badge reads **v1.8.0**)

### Promotional images (optional)
- Small promo tile: 440x280
- Marquee promo tile: 1400x560

---

## Privacy Tab

### Single purpose description
Gathers follower counts, account status, and activity dates for the social media accounts the user lists (in a CSV file, or optionally on an update page of the user's own Congress Knowledge app on their computer), and stores and reports on the results locally or types them into that page. Mastodon accounts, like Bluesky accounts, are looked up through the platform's public API: one request to the server named in the account's handle, with no login and no tab.

### Permission justifications

| Permission | Justification |
|---|---|
| `storage` | Saves the user's settings (per-platform delays, file name defaults, optional API credentials), resume state for interrupted runs, and partial results. Nothing is synced or sent to the developer. |
| `cookies` | Reads, without changing, whether login cookies exist for X, Instagram, Facebook, YouTube/Google, and LinkedIn, so the dashboard can show "Logged In" or "Not Logged In" for each. Cookie values are never stored or transmitted. |
| `tabs` | Opens each profile from the user's CSV (or from a Congress Knowledge update page, when that option is on) in a background tab, waits for it to load, asks the extension's content script for the follower count, and closes the tab. |
| `scripting` | Scrolls an X (Twitter) profile tab once when the latest post date hasn't loaded yet, so it can be read; used only on tabs the extension opened itself. Also registers the optional Congress Knowledge page script (bundled in the package) for the one local address the user enters, only while that option is on. |
| `downloads` | Saves files the user asks for: results CSV, database exports (JSON/CSV/SQL), issues CSV, statistics report, and log file. |
| `identity` | Runs the optional Google sign-in (OAuth2, read-only YouTube scope) for the YouTube Data API. Only starts when the user clicks "Sign in with Google". |

### Host permission justifications

| Host | Justification |
|---|---|
| `x.com`, `twitter.com` | Read follower counts and the latest post date from X profiles opened by the extension. |
| `www.instagram.com` | Read follower counts from Instagram profiles opened by the extension. |
| `www.facebook.com` | Read follower/like counts from Facebook Pages opened by the extension. |
| `www.youtube.com` | Read subscriber counts from YouTube channel pages when the YouTube Data API isn't configured. |
| `www.linkedin.com` | Read follower counts from LinkedIn profiles opened by the extension. |
| `public.api.bsky.app` | Look up Bluesky profiles with the public AT Protocol API. |
| `en.wikipedia.org` | Check that a Wikipedia article exists and when it was last edited, using the MediaWiki API. |
| `api.enterprise.wikimedia.com`, `auth.enterprise.wikimedia.com` | Optional: sign in to the user's own Wikimedia Enterprise account and look up articles. |
| `www.googleapis.com` | Optional: YouTube Data API v3 subscriber lookups with the user's API key or Google sign-in. |
| `*.house.gov`, `*.senate.gov` | Check that members' official websites listed in the CSV are reachable. These checks send no cookies. |

Mastodon needs no host permission: each account lives on its own server, so none can be listed, and Mastodon's public API answers any origin (`Access-Control-Allow-Origin: *`). The extension makes one request, without cookies or redirects, to the server named in the row's handle (`/api/v1/accounts/lookup`), and refuses IP addresses, ports, `localhost` and other private host names.

Optional host permissions (`optional_host_permissions`, not granted at install):

| Host | Justification |
|---|---|
| `http://localhost/*`, `http://127.0.0.1/*` | Optional and off by default. Requested only when the user switches on the Congress Knowledge option, for the one local address they type (the app runs on their own computer), and given back when they switch it off. Lets the extension's bundled page script fill in that app's update page after the user presses Start there. A match pattern without a port covers every port, so the service worker also checks the exact saved address, port included, on every message. |

Content script note (the content script matches X, Instagram, Facebook, YouTube, and LinkedIn pages): it does nothing on its own. It only reads the page when the extension's background worker sends it a request for a tab the extension opened, and it ignores messages from anywhere else.

### Remote code
**No, I am not using remote code.** All JavaScript is bundled in the package; the extension loads no external scripts, uses no `eval`, and its Content Security Policy is `script-src 'self'`.

### Data usage

Check these data types:

| Data type | Check? | Why |
|---|---|---|
| Personally identifiable information | No | The CSV (or the Congress Knowledge update page) lists social media accounts chosen by the user; nothing about the user is collected, and nothing is sent to the developer. |
| Health information | No | — |
| Financial and payment information | No | — |
| Authentication information | **Yes** | Optional credentials the user enters (YouTube API key or Google sign-in token, Wikimedia Enterprise username/password and tokens) are stored locally. Each is sent only to the service it signs in to (Google or Wikimedia), never to the developer. |
| Personal communications | No | — |
| Location | No | — |
| Web history | No | The extension visits only the profiles listed in the user's CSV or Congress Knowledge update page, and records no browsing history. Its Congress Knowledge page script reads nothing on the app's other pages. |
| User activity | No | — |
| Website content | **Yes** | Public profile data (follower counts, post dates, account status) is read from the profile pages the extension opens or from the platforms' public APIs (Bluesky, Mastodon, Wikipedia), and kept locally in the user's browser. With the optional Congress Knowledge option on, the account list is read from that app's update page on the user's own computer and the results are typed into that page; nothing goes to the developer. |

Certify all three:
- [x] I do not sell or transfer user data to third parties, outside of the approved use cases
- [x] I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- [x] I do not use or transfer user data to determine creditworthiness or for lending purposes

### Privacy policy URL
`https://github.com/privaterra/social-counts/blob/main/PRIVACY_POLICY.md`

The repository is public, so this loads for anyone; checked signed out on 2026-12-02. If the repository is ever made private again, this link returns 404 and the store listing would need the policy hosted somewhere else first (for example on your organization's website).

---

## Distribution Tab

- **Visibility:** Public
- **Regions:** All regions
- **Pricing:** Free

---

## Preparing the ZIP Package

Build from the release tag so the package contains exactly the released code:

```bash
git archive v1.8.0 | tar -x -C /tmp/social-counts-build
```
```bash
cd /tmp/social-counts-build && zip -r -X ../social-counts-v1.8.0.zip . -x ".*" -x "__MACOSX/*" -x "*.pem" -x "tests/*" -x "INSTALL.md" -x "README.md" -x "STORE_LISTING.md" -x "PRIVACY_POLICY.md" -x "RELEASE_NOTES_*" -x "sample/*"
```

(Create `/tmp/social-counts-build` first.) `manifest.json` must sit at the top level of the ZIP. The ZIP must not exceed 100 MB; v1.8.0 is about 62 KB. Simplest is to upload the copy attached to the v1.8.0 release (SHA-256 `83bf8538…59aa1703`), which is the one that was tested; a ZIP rebuilt elsewhere holds the same files but may not be byte-identical.

---

## Notes to Reviewer

Suggested text:

> Social Counts reads a CSV of social media accounts chosen by the user and collects public follower counts. For X, Instagram, Facebook, YouTube, and LinkedIn it opens each listed profile in a background tab, reads the count with its content script, and closes the tab; the content script is idle on pages the extension didn't open. Bluesky, Mastodon, Wikipedia, and (optionally) YouTube and Wikimedia Enterprise are looked up through their public APIs; a Mastodon account is looked up on the server named in its handle, which answers any origin, so no host permission is asked for it. All results stay in the user's browser; nothing is sent to the developer and there is no analytics. The cookies permission is read-only and only shows whether the user is logged in to each platform. The identity permission is used only when the user clicks "Sign in with Google" for the optional YouTube Data API. The optional host permissions for `http://localhost` and `http://127.0.0.1` are requested only if the user switches on the off-by-default Congress Knowledge option, which fills in a page of an app on the user's own computer; nothing is sent anywhere else.
>
> To test: save the lines below as a file named `accounts.csv`, then open the dashboard (toolbar icon → Open Dashboard → Get Started), choose that file, click Check, then Start Processing. The Bluesky, Mastodon, Wikipedia and website rows work without logging in to anything; the X row needs an X login to return a count. The optional API settings and the Congress Knowledge option need nothing for this test and can stay off.
>
> ```
> Member,Platform,Username
> Sen. Bernie Sanders (I-VT),X,@SenSanders
> Sen. Bernie Sanders (I-VT),bluesky,@sanders.senate.gov
> Rep. Mike Thompson (D-CA-04),mastodon,@repthompson@mastodon.social
> Sen. Lisa Murkowski (R-AK),wikipedia,https://en.wikipedia.org/wiki/Lisa_Murkowski
> Del. Eleanor Holmes Norton (D-DC-01),website,https://norton.house.gov
> ```
