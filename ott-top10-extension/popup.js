import { PROVIDERS_IN } from "./tmdb.js";

const els = {
  mode: document.getElementById("mode"),
  language: document.getElementById("language"),
  days: document.getElementById("days"),
  limit: document.getElementById("limit"),
  providers: document.getElementById("providers"),
  refresh: document.getElementById("refresh"),
  status: document.getElementById("status"),
  list: document.getElementById("list"),
  openOptions: document.getElementById("openOptions")
};

function setStatus(text, isError = false) {
  els.status.textContent = text;
  els.status.style.color = isError ? "#b00020" : "";
}

function getSelectedProviders() {
  return Array.from(els.providers.querySelectorAll("input[type=checkbox]"))
    .filter((c) => c.checked)
    .map((c) => c.value);
}

function posterUrl(path) {
  if (!path) return null;
  return `https://image.tmdb.org/t/p/w154${path}`;
}

function renderProviders() {
  els.providers.innerHTML = "";
  for (const p of PROVIDERS_IN) {
    const label = document.createElement("label");
    label.className = "pill";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.value = String(p.id);
    cb.style.margin = "0";
    const span = document.createElement("span");
    span.textContent = p.name;
    label.appendChild(cb);
    label.appendChild(span);
    els.providers.appendChild(label);
  }
}

async function send(type, payload) {
  return await chrome.runtime.sendMessage({ type, payload });
}

function itemCard(item) {
  const card = document.createElement("div");
  card.className = "card";

  const poster = document.createElement("div");
  poster.className = "poster";
  const pUrl = posterUrl(item.posterPath);
  if (pUrl) {
    const img = document.createElement("img");
    img.src = pUrl;
    img.alt = "";
    poster.appendChild(img);
  } else {
    poster.textContent = "No poster";
  }

  const meta = document.createElement("div");
  meta.className = "meta";

  const title = document.createElement("div");
  title.className = "title";
  title.textContent = item.title;

  const sub = document.createElement("div");
  sub.className = "sub";
  const typeBadge = document.createElement("span");
  typeBadge.className = "badge";
  typeBadge.textContent = item.mediaType === "tv" ? "Series" : "Movie";

  const rating = document.createElement("span");
  rating.className = "badge";
  const r = typeof item.rating === "number" ? item.rating.toFixed(1) : "—";
  const v = typeof item.votes === "number" ? item.votes : "—";
  rating.textContent = `⭐ ${r} (${v})`;

  const date = document.createElement("span");
  date.className = "badge";
  date.textContent = item.date || "Unknown date";

  sub.appendChild(typeBadge);
  sub.appendChild(rating);
  sub.appendChild(date);

  meta.appendChild(title);
  meta.appendChild(sub);

  const actions = document.createElement("div");
  actions.style.display = "grid";
  actions.style.gap = "6px";
  actions.style.justifyItems = "end";

  const watchedBtn = document.createElement("button");
  watchedBtn.className = "secondary";
  watchedBtn.textContent = "Watched";
  watchedBtn.addEventListener("click", async () => {
    watchedBtn.disabled = true;
    await send("MARK_WATCHED", { id: item.key });
    card.remove();
    const remaining = els.list.querySelectorAll(".card").length;
    if (remaining === 0) setStatus("All suggestions watched. Refresh to get more.");
  });

  const tmdbLink = document.createElement("a");
  tmdbLink.href = `https://www.themoviedb.org/${item.mediaType}/${item.id}`;
  tmdbLink.textContent = "TMDB";
  tmdbLink.target = "_blank";
  tmdbLink.rel = "noreferrer";
  tmdbLink.style.fontSize = "12px";
  tmdbLink.style.justifySelf = "end";

  actions.appendChild(watchedBtn);
  actions.appendChild(tmdbLink);

  card.appendChild(poster);
  card.appendChild(meta);
  card.appendChild(actions);
  return card;
}

async function refresh() {
  els.refresh.disabled = true;
  els.list.innerHTML = "";
  setStatus("Loading…");

  const payload = {
    mode: els.mode.value,
    language: els.language.value,
    days: Number(els.days.value || 120),
    providers: getSelectedProviders()
  };

  const res = await send("GET_SUGGESTIONS", payload);
  if (!res?.ok) {
    setStatus(res?.error || "Failed to load suggestions", true);
    els.refresh.disabled = false;
    return;
  }

  const limit = Number(els.limit.value || 10);
  const items = (res.data?.items || []).slice(0, limit);
  if (items.length === 0) {
    setStatus("No suggestions found (or all are marked watched). Try changing filters.", false);
    els.refresh.disabled = false;
    return;
  }

  setStatus(`Showing ${items.length} suggestions.`);
  for (const it of items) {
    els.list.appendChild(itemCard(it));
  }
  els.refresh.disabled = false;
}

els.refresh.addEventListener("click", refresh);
els.mode.addEventListener("change", refresh);
els.language.addEventListener("change", refresh);
els.limit.addEventListener("change", refresh);
els.days.addEventListener("change", () => {
  // avoid spamming requests as user types
  clearTimeout(window.__daysTimer);
  window.__daysTimer = setTimeout(refresh, 450);
});

els.openOptions.addEventListener("click", async (e) => {
  e.preventDefault();
  await chrome.runtime.openOptionsPage();
});

renderProviders();
refresh().catch((e) => setStatus(e instanceof Error ? e.message : String(e), true));

