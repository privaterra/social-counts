# Social Counts

A Google Chrome extension that obtains follower counts, last-updated dates, and status information for social media accounts listed in a CSV file.

## Supported Platforms

| Platform | Data Collected | Method |
|----------|---------------|--------|
| X / Twitter | Followers, last post date, account status | DOM scraping |
| Instagram | Followers, privacy status | DOM scraping |
| Facebook | Followers / likes | DOM scraping |
| YouTube | Subscribers, last upload | DOM scraping |
| Bluesky | Followers, following, posts | AT Protocol API |
| Wikipedia | Page existence, last revision | MediaWiki API |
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
- Click the **SC** icon in the toolbar
- The dashboard should open in a new tab showing the welcome screen
- Click **Get Started** to see the options panel

## Usage

### 1. Welcome Screen
Click the extension icon to open the dashboard. Click **Get Started** to continue.

### 2. Options Screen

**Login Status** — Shows whether you're currently logged into each social media platform in Chrome. This is informational; you need to be logged in for the scraping to access profile pages that require authentication.

**Bluesky API Credentials** — Optional. The extension uses Bluesky's public API, which works without credentials. Adding your handle and an [App Password](https://bsky.app/settings/app-passwords) can improve reliability for rate-limited lookups.

**Input File** — Click **Choose File** to select your CSV. Click **Check** to validate it. If valid, the button turns green and **Start Processing** appears.

**Output File** — Set the filename for the downloaded results CSV.

### 3. Processing
Click **Start Processing** to begin. The extension visits each account's profile page and extracts data. A progress bar shows completion percentage and estimated time.

### 4. Results
When finished, view the results table and click **Download CSV** to save.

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
- **Platform** values: `X`, `twitter`, `instagram`, `facebook`, `youtube`, `bluesky`, `wikipedia`, `website`
- A sample file is included at `sample/sample-input.csv`

### Output File

```csv
Member,Platform,Username,Followers,Last Updated,Status,Checked At
```

## Project Structure

```
social-counts/
├── manifest.json              # Chrome extension manifest (v3)
├── dashboard/
│   ├── dashboard.html         # Full-page dashboard UI
│   ├── dashboard.css          # Styles
│   └── dashboard.js           # Dashboard logic (ES module)
├── background/
│   └── service-worker.js      # Background processing, API calls, tab management
├── content/
│   └── scraper.js             # Content script for DOM scraping
├── lib/
│   ├── csv.js                 # CSV parsing, validation & generation
│   └── storage.js             # Chrome storage helpers
├── icons/                     # Extension icons (16, 48, 128px)
└── sample/
    └── sample-input.csv       # Example input file
```

## How It Works

- **Scraping platforms** (X, Instagram, Facebook, YouTube): The extension opens each profile in a background tab, injects a content script to extract data from the DOM, then closes the tab.
- **Bluesky**: Uses the public AT Protocol API (`app.bsky.actor.getProfile`) — no tab needed.
- **Wikipedia**: Uses the MediaWiki API to check page existence and last revision timestamp — no tab needed.
- **Website**: Performs an HTTP request to check accessibility — no tab needed.

## Permissions

| Permission | Why It's Needed |
|-----------|----------------|
| `storage` | Save settings, default filenames, Bluesky credentials |
| `cookies` | Detect whether you're logged into each platform |
| `tabs` | Open social media profile pages in background tabs for scraping |
| `scripting` | Inject content scripts into profile pages to extract data |
| `downloads` | Save the output CSV file to your computer |

## Troubleshooting

- **"Not Logged In" for a platform** — Open that platform in a Chrome tab and log in, then click Refresh Status.
- **Scraping returns "N/A"** — Social media sites frequently change their HTML. The selectors may need updating if a platform redesigns their profile pages.
- **Extension icon missing** — Click the puzzle-piece icon in Chrome's toolbar and pin "Social Counts".

## License

See [LICENSE](LICENSE) for details.
