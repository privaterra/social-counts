# Social Counts

A Google Chrome extension that obtains follower counts, last-updated dates, and status information for social media accounts listed in a CSV file.

## Supported Platforms

- **X / Twitter** - Follower count, last post date, account status
- **Instagram** - Follower count, account privacy status
- **Facebook** - Follower/like count
- **YouTube** - Subscriber count, last upload date
- **Bluesky** - Follower count, following count, posts count (via AT Protocol API)
- **Wikipedia** - Page existence, last revision date
- **Website** - Accessibility check

## Installation

1. Clone this repository or download the source
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable **Developer mode** (toggle in top-right)
4. Click **Load unpacked** and select this project folder
5. The Social Counts icon will appear in your toolbar

## Usage

1. Click the extension icon to open the dashboard
2. Review login status for each platform
3. (Optional) Configure Bluesky API credentials
4. Select your input CSV file and click **Check** to validate
5. Click **Start** to begin processing
6. Download the results as a CSV when complete

## CSV Format

### Input

```csv
Member,Platform,Username
Sen. Bernie Sanders (I-VT),X,@SenSanders
Rep. Alexandria Ocasio-Cortez (D-NY-14),instagram,@aoc
Sen. Bernie Sanders (I-VT),bluesky,@sanders.senate.gov
```

Required headers: `Member`, `Platform`, `Username`

### Output

```csv
Member,Platform,Username,Followers,Last Updated,Status,Checked At
```

## Project Structure

```
social-counts/
├── manifest.json              # Chrome extension manifest (v3)
├── dashboard/
│   ├── dashboard.html         # Main UI
│   ├── dashboard.css          # Styles
│   └── dashboard.js           # Dashboard logic
├── background/
│   └── service-worker.js      # Background processing & API calls
├── content/
│   └── scraper.js             # Content script for page scraping
├── lib/
│   ├── csv.js                 # CSV parsing & generation
│   └── storage.js             # Chrome storage helpers
├── icons/                     # Extension icons
└── sample/
    └── sample-input.csv       # Example input file
```

## How It Works

- **Scraping platforms** (X, Instagram, Facebook, YouTube): The extension opens each profile in a background tab, injects a content script to extract data from the DOM, then closes the tab.
- **Bluesky**: Uses the public AT Protocol API (`app.bsky.actor.getProfile`) - no authentication required for public profiles.
- **Wikipedia**: Uses the MediaWiki API to check page existence and last revision timestamp.
- **Website**: Performs a HEAD request to check accessibility.

## Permissions

- `storage` - Save settings and preferences
- `cookies` - Detect login status for platforms
- `tabs` - Open profile pages for scraping
- `scripting` - Inject content scripts
- `downloads` - Save output CSV files

## License

See [LICENSE](LICENSE) for details.
