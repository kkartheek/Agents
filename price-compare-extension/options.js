const elSerpKey = document.getElementById("serpKey");
const elMaxResults = document.getElementById("maxResults");
const elSave = document.getElementById("save");
const elToggle = document.getElementById("toggle");
const elStatus = document.getElementById("status");

function setStatus(text, isError = false) {
  elStatus.textContent = text;
  elStatus.style.color = isError ? "#b00020" : "";
}

async function load() {
  const { serpApiKey, maxResults } = await chrome.storage.sync.get({
    serpApiKey: "",
    maxResults: 10
  });
  elSerpKey.value = serpApiKey || "";
  elMaxResults.value = String(maxResults || 10);
}

elSave.addEventListener("click", async () => {
  const serpApiKey = String(elSerpKey.value || "").trim();
  const maxResults = Math.max(3, Math.min(20, Number(elMaxResults.value || 10)));
  if (!serpApiKey) {
    setStatus("Please paste your SerpAPI key.", true);
    return;
  }
  await chrome.storage.sync.set({ serpApiKey, maxResults });
  setStatus("Saved.");
});

elToggle.addEventListener("click", () => {
  if (elSerpKey.type === "password") {
    elSerpKey.type = "text";
    elToggle.textContent = "Hide key";
  } else {
    elSerpKey.type = "password";
    elToggle.textContent = "Show key";
  }
});

load().catch((e) => setStatus(e instanceof Error ? e.message : String(e), true));

