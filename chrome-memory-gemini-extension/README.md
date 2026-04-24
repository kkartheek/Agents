# Gemini Chrome Memory Monitor (Extension)

## Install (Load unpacked)

1. Open Chrome and go to `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select this folder: `chrome-memory-gemini-extension`

## Configure

1. Click the extension → **Options**
2. Paste your **Gemini API key** → **Save**

## Use

1. Open the extension popup
2. Pick a **frequency**
3. Click **Start** (or **Run now**)

The popup + badge will show:

- **Green**: good (<25%)
- **Yellow**: moderate (<50%)
- **Orange**: medium (<75%)
- **Red**: high (>=75%)

## Notes

- Memory is computed from Chrome processes' **private memory** via `chrome.processes`.
- Total system memory comes from `chrome.system.memory`.

