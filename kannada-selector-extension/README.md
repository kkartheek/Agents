# Selection → Kannada Translator (Chrome Extension)

Translates selected text (English or German, auto-detected) into **Kannada**.

## Install (Developer mode)

1. Open Chrome and go to `chrome://extensions`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked**
4. Select this folder:
   - `c:\Users\kartheek\Documents\agents\kannada-selector-extension`

## Use

- Select any text on a page
- Right-click → **Translate selection to Kannada**
  - The extension will attempt to replace the selection with Kannada
  - If replacement is blocked by the page, it will copy the Kannada translation to your clipboard and show a toast

You can also click the extension icon and use the popup button to translate the current selection (shows the Kannada result in the popup).

## Notes

- This uses an **unofficial** Google Translate endpoint:
  - `https://translate.googleapis.com/translate_a/single?...`
- If you want a more reliable/official solution, we can switch to a paid API (Google Cloud Translate) or a self-hosted translator (LibreTranslate).

