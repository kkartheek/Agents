function getActiveEditableElement() {
  const el = document.activeElement;
  if (!el) return null;
  if (el.tagName === "TEXTAREA") return el;
  if (el.tagName === "INPUT") {
    const type = (el.getAttribute("type") || "").toLowerCase();
    // Allow common text-like inputs.
    if (!type || ["text", "search", "url", "email", "tel", "password"].includes(type)) return el;
  }
  return null;
}

function replaceSelectionInInput(el, replacementText) {
  const start = el.selectionStart ?? 0;
  const end = el.selectionEnd ?? 0;
  const value = el.value ?? "";
  const next = value.slice(0, start) + replacementText + value.slice(end);
  el.value = next;
  const caret = start + replacementText.length;
  el.setSelectionRange(caret, caret);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function replaceSelectionInPage(replacementText) {
  const activeEditable = getActiveEditableElement();
  if (activeEditable) {
    replaceSelectionInInput(activeEditable, replacementText);
    return true;
  }

  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return false;

  // Only replace if selection is within a single range.
  const range = sel.getRangeAt(0);
  if (range.collapsed) return false;

  try {
    range.deleteContents();
    range.insertNode(document.createTextNode(replacementText));

    // Move caret to end of inserted text.
    sel.removeAllRanges();
    const newRange = document.createRange();
    newRange.setStart(range.endContainer, range.endOffset);
    newRange.collapse(true);
    sel.addRange(newRange);
    return true;
  } catch {
    // Some pages block DOM edits in selection; fall back below.
  }

  // Fallback: execCommand (deprecated but still works in many places)
  try {
    return document.execCommand("insertText", false, replacementText);
  } catch {
    return false;
  }
}

let lastToastEl = null;
function toast(text, isError = false) {
  if (lastToastEl && lastToastEl.isConnected) lastToastEl.remove();
  const el = document.createElement("div");
  lastToastEl = el;
  el.textContent = text;
  el.style.position = "fixed";
  el.style.zIndex = "2147483647";
  el.style.right = "16px";
  el.style.bottom = "16px";
  el.style.maxWidth = "420px";
  el.style.padding = "10px 12px";
  el.style.borderRadius = "10px";
  el.style.font = "13px/1.35 system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
  el.style.color = "white";
  el.style.background = isError ? "rgba(180, 30, 30, 0.92)" : "rgba(20, 20, 20, 0.92)";
  el.style.boxShadow = "0 10px 30px rgba(0,0,0,0.25)";
  el.style.backdropFilter = "blur(6px)";
  document.documentElement.appendChild(el);
  setTimeout(() => {
    if (el.isConnected) el.remove();
  }, isError ? 6000 : 2500);
}

chrome.runtime.onMessage.addListener((msg) => {
  if (!msg || typeof msg !== "object") return;

  if (msg.type === "REPLACE_SELECTION") {
    const text = typeof msg.text === "string" ? msg.text : "";
    if (!text) return;
    const ok = replaceSelectionInPage(text);
    if (!ok) {
      toast("Translated to Kannada (couldn't auto-replace). Copied to clipboard.", false);
      navigator.clipboard?.writeText(text).catch(() => {});
    }
  }

  if (msg.type === "SHOW_TRANSLATION_ERROR") {
    const message = typeof msg.message === "string" ? msg.message : "Translation failed";
    toast(message, true);
  }
});

