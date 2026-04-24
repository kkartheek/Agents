const STORAGE_KEY = "ollamaModel";

async function load() {
  const res = await chrome.storage.sync.get([STORAGE_KEY]);
  document.getElementById("apiKey").value = res[STORAGE_KEY] || "";
}

async function save() {
  const apiKey = (document.getElementById("apiKey").value || "").trim();
  await chrome.storage.sync.set({ [STORAGE_KEY]: apiKey });
  setStatus(apiKey ? "Saved." : "Cleared.");
}

function setStatus(msg) {
  const el = document.getElementById("statusText");
  el.textContent = msg;
  window.clearTimeout(setStatus._t);
  setStatus._t = window.setTimeout(() => {
    el.textContent = "";
  }, 2500);
}



async function init() {
  document.getElementById("saveBtn").addEventListener("click", async () => {
    try {
      await save();
    } catch (e) {
      setStatus(String(e?.message || e));
    }
  });


  await load();
}

init().catch((e) => setStatus(String(e?.message || e)));

