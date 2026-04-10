const elQ = document.getElementById("q");
const elGo = document.getElementById("go");
const elStatus = document.getElementById("status");
const elBest = document.getElementById("best");
const elList = document.getElementById("list");
const elFromPage = document.getElementById("fromPage");
const elOpenFull = document.getElementById("openFull");
const elOpenOptions = document.getElementById("openOptions");

function setStatus(text, isError = false) {
  elStatus.textContent = text;
  elStatus.style.color = isError ? "#b00020" : "";
}

async function send(type, payload) {
  return await chrome.runtime.sendMessage({ type, payload });
}

function card(item) {
  const a = document.createElement("a");
  a.className = "card";
  a.href = item.link;
  a.target = "_blank";
  a.rel = "noreferrer";
  a.style.color = "inherit";
  a.style.textDecoration = "none";

  const thumb = document.createElement("div");
  thumb.className = "thumb";
  if (item.thumbnail) {
    const img = document.createElement("img");
    img.src = item.thumbnail;
    img.alt = "";
    thumb.appendChild(img);
  } else {
    thumb.textContent = "No img";
  }

  const meta = document.createElement("div");
  meta.className = "meta";
  const t = document.createElement("div");
  t.className = "title";
  t.textContent = item.title;
  const sub = document.createElement("div");
  sub.className = "sub";
  const p = document.createElement("span");
  p.className = "pill";
  p.textContent = item.priceText || "—";
  const s = document.createElement("span");
  s.className = "pill";
  s.textContent = item.source || "Store";
  sub.appendChild(p);
  sub.appendChild(s);
  meta.appendChild(t);
  meta.appendChild(sub);

  const go = document.createElement("div");
  go.style.fontWeight = "800";
  go.style.opacity = "0.8";
  go.textContent = "›";

  a.appendChild(thumb);
  a.appendChild(meta);
  a.appendChild(go);
  return a;
}

function render(data) {
  elList.innerHTML = "";
  elBest.innerHTML = "";
  elBest.style.display = "none";

  const best = data.best;
  if (best) {
    elBest.style.display = "grid";
    const title = document.createElement("div");
    title.className = "bestTitle";
    title.textContent = "Best price suggestion";

    const bestCard = card(best);
    bestCard.style.border = "0";
    bestCard.style.padding = "0";

    elBest.appendChild(title);
    elBest.appendChild(bestCard);
  }

  for (const it of data.items || []) {
    elList.appendChild(card(it));
  }
}

async function runSearch(query) {
  const q = String(query || "").trim();
  if (!q) {
    setStatus("Enter a product name.");
    return;
  }

  elGo.disabled = true;
  setStatus("Searching…");
  try {
    const res = await send("SEARCH", { query: q, country: "in", currency: "INR" });
    if (!res?.ok) throw new Error(res?.error || "Search failed");
    setStatus(`Found ${res.data.items?.length || 0} results.`);
    render(res.data);
  } catch (e) {
    setStatus(e instanceof Error ? e.message : String(e), true);
  } finally {
    elGo.disabled = false;
  }
}

elGo.addEventListener("click", () => runSearch(elQ.value));
elQ.addEventListener("keydown", (e) => {
  if (e.key === "Enter") runSearch(elQ.value);
});

elFromPage.addEventListener("click", async () => {
  setStatus("Reading selection…");
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error("No active tab");
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => (window.getSelection?.()?.toString?.() || "").trim()
    });
    if (!result) throw new Error("No text selected on the page.");
    elQ.value = result;
    await runSearch(result);
  } catch (e) {
    setStatus(e instanceof Error ? e.message : String(e), true);
  }
});

elOpenFull.addEventListener("click", async () => {
  const q = String(elQ.value || "").trim();
  if (!q) return;
  const url = chrome.runtime.getURL(`results.html?q=${encodeURIComponent(q)}`);
  await chrome.tabs.create({ url });
});

elOpenOptions.addEventListener("click", async (e) => {
  e.preventDefault();
  await chrome.runtime.openOptionsPage();
});

