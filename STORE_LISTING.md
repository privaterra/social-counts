# Chrome Web Store Listing — Submission Reference

This file contains all the information needed to submit Social Counts to the Chrome Web Store Developer Dashboard.

---

## Item Details

### Name
Social Counts

### Short Description (132 characters max)
Track follower counts and status for social media accounts. Import a CSV, get results for X, Instagram, YouTube, Bluesky & more.

### Detailed Description

Social Counts reads a list of social media accounts from a CSV file and gathers key metrics for each one — follower counts, last activity dates, and account status — across 8 platforms.

SUPPORTED PLATFORMS
- X / Twitter — follower count, last post date, account status
- Instagram — follower count, privacy status
- Facebook — follower and like counts
- YouTube — subscriber count, last upload date (supports API key or Google OAuth2)
- LinkedIn — follower count
- Bluesky — followers, following, post count (via AT Protocol API)
- Wikipedia — page existence, last revision date, watchers count (with Enterprise API)
- Websites — accessibility check (HTTP HEAD/GET)

HOW IT WORKS
1. Click the extension icon to open the dashboard
2. Upload your CSV file with Member, Platform, and Username columns
3. Click Check to validate, then Start Processing
4. View results in a table and download as CSV

DATABASE
- Create named databases to store results across runs
- Track "already existing" entries and "change from first lookup" over time
- Full CRUD management: create, rename, set default, delete
- Export any database as JSON, CSV, or SQL
- Import a previously exported JSON or CSV file to restore or merge a database

REPORTS
- Summary of the last run: success count, errors, skipped, and not-obtained
- Detailed issues table with per-entry error information
- Download a filtered CSV of failed entries for easy re-run

STATISTICS
- Per-platform stats table: item count, timing, success/error/skip rates
- Top 10 by follower count, filterable by platform and chamber (Sen./Rep.)
- Top 10 by growth percentage (when multiple runs are stored)
- Save a full statistics report as a text file

YOUTUBE DATA API (OPTIONAL)
- Two authentication methods: Google Sign-In (OAuth2) or API Key
- Faster and more reliable than tab-based scraping
- Automatic detection of API configuration issues with helpful error messages

WIKIMEDIA ENTERPRISE API (OPTIONAL)
- Enhanced Wikipedia lookups with watchers count and structured metadata
- Automatic token management (24-hour access tokens, 90-day refresh tokens)
- Falls back to free MediaWiki API if Enterprise API is unavailable
- Free tier includes 50,000 requests per month

PROCESSING FEATURES
- Real-time progress bar with ETA in days/hours/minutes
- Per-platform rate-limit delays with auto-increase on detection
- Stop and resume processing at any point
- Download partial results during a run
- Verbose log file option for troubleshooting

QUICK ACCESS POPUP
- Stop, Save, and Resume controls without opening the dashboard
- Status indicator shows processing state

Built for researchers, advocacy organizations, congressional offices, and anyone who needs to track social media presence across multiple accounts and platforms.

All processing happens locally in your browser. No data is sent to any external server. See the privacy policy for full details.

### Version
1.6.0

---

## Category & Tags

### Category
Productivity

### Additional Category (optional)
Social & Communication

### Tags
social media, followers, analytics, CSV, tracking, Twitter, Instagram, YouTube, Bluesky, Facebook, LinkedIn, Wikipedia

### Language
English

---

## Icons & Graphics

### Store Icon (128x128 PNG, required)
File: `icons/icon128.png`

### Screenshots (1280x800 or 640x400 PNG/JPG, at least 1 required, up to 5)

Recommended screenshots to capture:

1. **Dashboard Welcome Screen** — The initial landing page with the "Get Started" button and feature overview
2. **Options & Settings** — The setup tab showing login status, Bluesky credentials, YouTube API configuration, rate limiting, and file settings
3. **Processing in Progress** — The progress bar at ~50% with live log entries showing results for different platforms
4. **Results Table** — The completed results table showing members, platforms, follower counts, and statuses
5. **Database & Statistics** — The database management tab or statistics tab showing platform stats and top 10 rankings

Screenshot dimensions: 1280x800 (preferred) or 640x400

### Promotional Images (optional)
- Small promo tile: 440x280 PNG
- Marquee promo tile: 1400x560 PNG

---

## Privacy

### Single Purpose Description
This extension gathers follower counts, account status, and activity dates from social media profiles listed in a user-provided CSV file.

### Permission Justifications

| Permission | Justification |
|---|---|
| `storage` | Save user settings (rate-limit delays, Bluesky credentials, YouTube API credentials, Wikimedia Enterprise credentials, file defaults), resume state for interrupted runs, partial results, and database collections |
| `cookies` | Read-only check of whether the user is logged into each social media platform (X, Instagram, Facebook, YouTube, LinkedIn). No cookies are created, modified, or deleted |
| `tabs` | Open social media profile pages in background tabs to scrape publicly visible follower counts and account data. Tabs are closed immediately after extraction |
| `scripting` | Inject content scripts into loaded profile pages to extract follower counts and other data from the page DOM |
| `downloads` | Save output files (CSV results, JSON/CSV/SQL database exports, log files, statistics reports) to the user's download folder |
| `identity` | Initiate the optional Google OAuth2 sign-in flow for YouTube Data API access. Opens a Google sign-in window; no identity data is collected by the extension |

### Host Permission Justifications

| Host | Justification |
|---|---|
| `x.com`, `twitter.com` | Load X/Twitter profile pages in background tabs to scrape follower counts |
| `www.instagram.com` | Load Instagram profile pages in background tabs to scrape follower counts |
| `www.facebook.com` | Load Facebook pages in background tabs to scrape follower/like counts |
| `www.youtube.com` | Load YouTube channel pages in background tabs to scrape subscriber counts |
| `www.linkedin.com` | Load LinkedIn profiles in background tabs to scrape follower counts |
| `bsky.app`, `public.api.bsky.app` | Call the public Bluesky AT Protocol API to retrieve profile follower counts (no scraping needed) |
| `en.wikipedia.org` | Call the MediaWiki API to check page existence and last revision date |
| `www.googleapis.com` | Call the YouTube Data API v3 for subscriber count lookups (optional, user-configured) |
| `api.enterprise.wikimedia.com` | Call the Wikimedia Enterprise API for Wikipedia article lookups (optional, user-configured) |
| `auth.enterprise.wikimedia.com` | Authenticate with the Wikimedia Enterprise API to obtain access tokens (optional, user-configured) |
| `*.house.gov`, `*.senate.gov` | Perform HTTP HEAD/GET requests to verify that congressional member websites are accessible. Website checks for other domains listed in the CSV are made without cookies; private and local-network addresses are refused |

### Data Usage Disclosures

For each data type listed in the Chrome Web Store privacy form:

| Data Type | Collected? | Details |
|---|---|---|
| Personally identifiable information | No | — |
| Health information | No | — |
| Financial and payment information | No | — |
| Authentication information | No | Bluesky app passwords, API keys, and Wikimedia Enterprise credentials are stored locally only, never transmitted to developer servers |
| Personal communications | No | — |
| Location | No | — |
| Web history | No | — |
| User activity | No | — |
| Website content | Yes | Publicly visible social media profile data (follower counts, post dates) is read from profile pages. This data is processed locally and never transmitted externally |

### Certifications
- [x] This extension does not sell user data to third parties
- [x] This extension does not use or transfer user data for purposes unrelated to its core functionality
- [x] This extension does not use or transfer user data to determine creditworthiness or for lending purposes

### Privacy Policy URL
`https://github.com/privaterra/social-counts/blob/main/PRIVACY_POLICY.md`

(Alternatively, host on GitHub Pages: `https://privaterra.github.io/social-counts/PRIVACY_POLICY`)

---

## Distribution

### Visibility
Public

### Regions
All regions

### Pricing
Free

---

## Preparing the ZIP Package

```bash
cd social-counts
zip -r ../social-counts.zip . \
  -x ".*" \
  -x "__MACOSX/*" \
  -x "*.pem" \
  -x "tests/*" \
  -x "INSTALL.md" \
  -x "README.md" \
  -x "STORE_LISTING.md" \
  -x "PRIVACY_POLICY.md" \
  -x "sample/*"
```

The ZIP must not exceed 100 MB.

---

## Review Notes (optional field during submission)

Suggested text for the "Notes to reviewer" field:

> This extension processes social media profile data entirely within the user's browser. It opens profile pages in background tabs to extract publicly visible follower counts, then closes the tabs. The only outbound API calls are to public endpoints (Bluesky, Wikipedia/MediaWiki, Wikimedia Enterprise, YouTube Data API) and HTTP checks for congressional websites. No user data is collected or transmitted to any server controlled by the developer. The cookies permission is used read-only to show login status. The identity permission is used only for the optional Google OAuth2 sign-in flow for YouTube. The Wikimedia Enterprise API is optional and requires the user to configure their own account credentials.
