# Best Price Finder (Multi-store) — Chrome Extension

Searches a product across multiple online stores and suggests the **best price**.

Designed to be **low CPU**:
- No always-on content scripts
- No polling
- Runs only when you search (popup) or use the right-click menu
- Caches results for ~30 minutes

## Install

1. Open Chrome → `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select this folder:
   - `c:\Users\kartheek\Documents\agents\price-compare-extension`

## Configure (required)

This uses SerpAPI (Google Shopping results), which aggregates many stores.

1. Open extension **Options**
2. Paste your **SerpAPI key**
3. Click **Save**

## Use

- Click the extension icon → type a product name → **Search**
- Or select text on any page → right-click → **Find best price**

## Notes

- “Best price” comes from the cheapest result returned by the shopping aggregator.
- If you want **direct store-only** comparisons (Amazon/Flipkart/Myntra/Ajio etc.), we can add official affiliate APIs per store (needs API keys/approval).

