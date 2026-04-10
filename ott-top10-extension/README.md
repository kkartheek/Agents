# India OTT Top 10 Suggestions (Chrome Extension)

Shows “latest, best-rated” **English** or **Telugu** movies/series available in **India** across major OTT providers (via TMDB watch providers), and lets you mark items as **Watched** so they stop appearing.

## Install

1. Open Chrome → `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select this folder:
   - `c:\Users\kartheek\Documents\agents\ott-top10-extension`

## Configure (required)

This extension uses TMDB. Add your **TMDB API Read Access Token (v4)**:

1. Click the extension → **Options**
2. Paste your token and click **Save**

## Use

- Open the extension popup
- Choose:
  - **Mode**: Movies / Series / Both
  - **Language**: English / Telugu
  - **Latest window**: e.g. last 120 days
  - **Providers** (optional): Netflix / Prime / Hotstar / Zee5 / SonyLIV / JioCinema / aha…
- Click **Refresh**
- Click **Watched** to remove a suggestion permanently (until you clear watched list in Options)

## Notes / limitations

- “Across major OTTs” is approximated using TMDB’s **watch providers** for region `IN`.
- Provider availability can be incomplete or slightly inaccurate.
- Rankings use TMDB `vote_average` with a `vote_count` threshold to reduce spam.

