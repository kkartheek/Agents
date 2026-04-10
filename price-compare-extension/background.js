const MENU_ID = "best-price-search-selection";
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: MENU_ID,
    title: "Find best price for “%s”",
    contexts: ["selection"]
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab?.id) return;
  if (info.menuItemId !== MENU_ID) return;
  const q = (info.selectionText || "").trim();
  if (!q) return;

  // Open popup-like result in a new tab (simple + low CPU).
  const url = chrome.runtime.getURL(`results.html?q=${encodeURIComponent(q)}`);
  await chrome.tabs.create({ url });
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "SEARCH") {
      const { query, country, currency } = msg.payload || {};
      const data = await searchBestPrices({
        query: String(query || "").trim(),
        country: String(country || "in").toLowerCase(),
        currency: String(currency || "INR").toUpperCase()
      });
      sendResponse({ ok: true, data });
      return;
    }
  })().catch((e) => {
    sendResponse({ ok: false, error: e instanceof Error ? e.message : String(e) });
  });
  return true;
});

async function getSettings() {
  const defaults = {
    serpApiKey: "",
    maxResults: 10
  };
  const s = await chrome.storage.sync.get(defaults);
  return {
    serpApiKey: String(s.serpApiKey || "").trim(),
    maxResults: Math.max(3, Math.min(20, Number(s.maxResults || 10)))
  };
}

function cacheKey({ query, country, currency }) {
  return `cache:${country}:${currency}:${query.toLowerCase()}`;
}

async function searchBestPrices({ query, country, currency }) {
  if (!query) throw new Error("Enter a product name to search.");

  const settings = await getSettings();
  if (!settings.serpApiKey) {
    throw new Error("SerpAPI key not set. Open Options and paste your SerpAPI API key.");
  }

  const key = cacheKey({ query, country, currency });
  const now = Date.now();
  const cached = await chrome.storage.session.get({ [key]: null });
  if (cached?.[key] && (now - cached[key].ts) < CACHE_TTL_MS) {
    return cached[key].data;
  }

  // SerpAPI Google Shopping: returns many merchants in one call (acts like multi-store).
  // Docs: https://serpapi.com/google-shopping-api (requires API key)
  const url = new URL("https://serpapi.com/search.json");
  url.searchParams.set("engine", "google_shopping");
  url.searchParams.set("q", query);
  url.searchParams.set("gl", country); // "in"
  url.searchParams.set("hl", "en");
  url.searchParams.set("api_key", settings.serpApiKey);

  const res = await fetch(url.toString(), { method: "GET" });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Search failed (${res.status}): ${txt || res.statusText}`);
  }
  const json = await res.json();
  const raw = Array.isArray(json?.shopping_results) ? json.shopping_results : [];

  const items = raw
    .map((r) => normalizeShoppingResult(r, currency))
    .filter(Boolean);

  if (items.length === 0) {
    throw new Error("No results found. Try a more specific query.");
  }

  items.sort((a, b) => (a.priceValue ?? Infinity) - (b.priceValue ?? Infinity));
  const top = items.slice(0, settings.maxResults);

  const data = {
    query,
    fetchedAt: now,
    items: top,
    best: top[0] || null
  };

  await chrome.storage.session.set({ [key]: { ts: now, data } });
  return data;
}

function parsePriceToNumber(priceStr) {
  if (!priceStr || typeof priceStr !== "string") return null;
  // Keep digits + decimal separator, drop currency symbols/words/commas.
  const cleaned = priceStr.replace(/[^0-9.]/g, "");
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function normalizeShoppingResult(r, currency) {
  if (!r || typeof r !== "object") return null;
  const title = r.title || r.product_title || "";
  const link = r.link || r.product_link || r.serpapi_product_api || "";
  const source = r.source || r.merchant || r.store || "";
  const price = r.price || r.extracted_price || "";
  const thumb = r.thumbnail || r.image || "";

  const priceStr = typeof price === "string" ? price : (typeof r.price === "string" ? r.price : "");
  const priceValue =
    typeof r.extracted_price === "number"
      ? r.extracted_price
      : parsePriceToNumber(priceStr);

  if (!title || !link) return null;

  return {
    title,
    source: source || "Store",
    link,
    thumbnail: thumb || null,
    priceText: priceStr || (priceValue != null ? `${currency} ${priceValue}` : "—"),
    priceValue
  };
}

