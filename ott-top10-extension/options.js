const keyEl = document.getElementById("key");
const saveBtn = document.getElementById("save");
const toggleBtn = document.getElementById("toggle");
const clearBtn = document.getElementById("clear");
const statusEl = document.getElementById("status");

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.style.color = isError ? "#b00020" : "";
}

async function load() {
  const { tmdbApiKey } = await chrome.storage.sync.get({ tmdbApiKey: "" });
  keyEl.value = tmdbApiKey || "";
}

saveBtn.addEventListener("click", async () => {
  const value = (keyEl.value || "").trim();
  if (!value) {
    setStatus("Please paste your TMDB v4 read token.", true);
    return;
  }
  await chrome.storage.sync.set({ tmdbApiKey: value });
  setStatus("Saved.");
});

toggleBtn.addEventListener("click", () => {
  if (keyEl.type === "password") {
    keyEl.type = "text";
    toggleBtn.textContent = "Hide";
  } else {
    keyEl.type = "password";
    toggleBtn.textContent = "Show";
  }
});

clearBtn.addEventListener("click", async () => {
  await chrome.storage.local.set({ watchedIds: [] });
  setStatus("Watched list cleared.");
});

load().catch((e) => setStatus(e instanceof Error ? e.message : String(e), true));

