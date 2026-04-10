const btn = document.getElementById("btn");
const statusEl = document.getElementById("status");
const outEl = document.getElementById("out");

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.style.color = isError ? "#b00020" : "";
}

async function getSelectionTextFromTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error("No active tab");

  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => window.getSelection?.()?.toString?.() || ""
  });
  return (result || "").trim();
}

async function translate(text) {
  const url =
    "https://translate.googleapis.com/translate_a/single" +
    "?client=gtx&sl=auto&tl=kn&dt=t&q=" +
    encodeURIComponent(text);

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Translate request failed (${res.status})`);
  const data = await res.json();
  const chunks = Array.isArray(data?.[0]) ? data[0] : null;
  if (!chunks) throw new Error("Unexpected translate response");
  const translated = chunks
    .map((c) => (Array.isArray(c) && typeof c[0] === "string" ? c[0] : ""))
    .join("")
    .trim();
  if (!translated) throw new Error("Empty translation result");
  return translated;
}

btn.addEventListener("click", async () => {
  outEl.value = "";
  setStatus("");
  btn.disabled = true;
  try {
    setStatus("Reading selection…");
    const text = await getSelectionTextFromTab();
    if (!text) throw new Error("No text selected");
    setStatus("Translating…");
    const kn = await translate(text);
    outEl.value = kn;
    setStatus("Done. (Use right-click to auto-replace selection.)");
  } catch (e) {
    setStatus(e instanceof Error ? e.message : String(e), true);
  } finally {
    btn.disabled = false;
  }
});

