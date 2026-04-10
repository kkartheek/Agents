const MENU_ID = "translate-selection-to-kannada";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: MENU_ID,
    title: "Translate selection to Kannada",
    contexts: ["selection"]
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab?.id) return;
  if (info.menuItemId !== MENU_ID) return;

  const selectedText = (info.selectionText ?? "").trim();
  if (!selectedText) return;

  try {
    const kannada = await translateToKannada(selectedText);
    await chrome.tabs.sendMessage(tab.id, { type: "REPLACE_SELECTION", text: kannada });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await chrome.tabs.sendMessage(tab.id, { type: "SHOW_TRANSLATION_ERROR", message });
  }
});

async function translateToKannada(text) {
  // Unofficial Google translate endpoint (no API key).
  // sl=auto auto-detects (works for English/German).
  const url =
    "https://translate.googleapis.com/translate_a/single" +
    "?client=gtx&sl=auto&tl=kn&dt=t&q=" +
    encodeURIComponent(text);

  const res = await fetch(url, {
    method: "GET",
    headers: {
      "Accept": "application/json,text/plain,*/*"
    }
  });

  if (!res.ok) {
    throw new Error(`Translate request failed (${res.status})`);
  }

  /** @type {any} */
  const data = await res.json();
  // data[0] is an array of translation chunks: [[translated, original, ...], ...]
  const chunks = Array.isArray(data?.[0]) ? data[0] : null;
  if (!chunks) throw new Error("Unexpected translate response");

  const translated = chunks
    .map((c) => (Array.isArray(c) && typeof c[0] === "string" ? c[0] : ""))
    .join("")
    .trim();

  if (!translated) throw new Error("Empty translation result");
  return translated;
}

