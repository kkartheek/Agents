const elQ = document.getElementById("q");
const elGo = document.getElementById("go");
const elStatus = document.getElementById("status");
const elGrid = document.getElementById("grid");
const elCopyBest = document.getElementById("copyBest");
const elOpenOptions = document.getElementById("openOptions");

let lastData = null;

function setStatus(text, isError = false) {
  elStatus.textContent = text;
  elStatus.style.color = isError ? "#b00020" : "";
}

async function send(type, payload) {
  return await chrome.runtime.sendMessage({ type, payload });
}

function card(item, isBest) {
  const a = document.createElement("a");
  a.className = "card" + (isBest ? " best" : "");
  a.href = item.link;
  a.target = "_blank";
  a.rel = "noreferrer";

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

  a.appendChild(thumb);
  a.appendChild(meta);
  return a;
}

function render(data) {
  elGrid.innerHTML = "";
  const bestLink = data?.best?.link || "";
  for (const it of data.items || []) {
    elGrid.appendChild(card(it, it.link === bestLink));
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
    lastData = res.data;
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

elCopyBest.addEventListener("click", async () => {
  const link = lastData?.best?.link;
  if (!link) return;
  await navigator.clipboard.writeText(link);
  setStatus("Copied best link to clipboard.");
});

elOpenOptions.addEventListener("click", async (e) => {
  e.preventDefault();
  await chrome.runtime.openOptionsPage();
});

// Read initial query from URL ?q=
const params = new URLSearchParams(location.search);
const q0 = (params.get("q") || "").trim();
if (q0) {
  elQ.value = q0;
  runSearch(q0);
}

