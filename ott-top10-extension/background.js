import { tmdbGet, daysAgoISO, uniqBy } from "./tmdb.js";

const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "GET_SUGGESTIONS") {
      const data = await getSuggestions(msg.payload || {});
      sendResponse({ ok: true, data });
      return;
    }
    if (msg.type === "MARK_WATCHED") {
      const { id } = msg.payload || {};
      if (!id) throw new Error("Missing id");
      await markWatched(String(id));
      sendResponse({ ok: true });
      return;
    }
    if (msg.type === "UNMARK_WATCHED") {
      const { id } = msg.payload || {};
      if (!id) throw new Error("Missing id");
      await unmarkWatched(String(id));
      sendResponse({ ok: true });
      return;
    }
    if (msg.type === "GET_WATCHED") {
      const watched = await getWatchedSet();
      sendResponse({ ok: true, data: Array.from(watched) });
      return;
    }
  })().catch((e) => {
    sendResponse({ ok: false, error: e instanceof Error ? e.message : String(e) });
  });
  return true;
});

async function getApiKey() {
  const { tmdbApiKey } = await chrome.storage.sync.get({ tmdbApiKey: "" });
  return (tmdbApiKey || "").trim();
}

async function getWatchedSet() {
  const { watchedIds } = await chrome.storage.local.get({ watchedIds: [] });
  return new Set((watchedIds || []).map(String));
}

async function markWatched(id) {
  const set = await getWatchedSet();
  set.add(String(id));
  await chrome.storage.local.set({ watchedIds: Array.from(set) });
}

async function unmarkWatched(id) {
  const set = await getWatchedSet();
  set.delete(String(id));
  await chrome.storage.local.set({ watchedIds: Array.from(set) });
}

function cacheKey(payload) {
  const stable = {
    mode: payload.mode || "movies",
    language: payload.language || "en",
    providers: Array.isArray(payload.providers) ? payload.providers.slice().sort() : [],
    days: payload.days ?? 120
  };
  return `cache:${JSON.stringify(stable)}`;
}

async function getSuggestions(payload) {
  const apiKey = await getApiKey();
  if (!apiKey) {
    throw new Error("TMDB API key not set. Open extension Options and add your key.");
  }

  const key = cacheKey(payload);
  const now = Date.now();
  const cached = await chrome.storage.session.get({ [key]: null });
  if (cached?.[key] && (now - cached[key].ts) < CACHE_TTL_MS) {
    return await filterWatched(cached[key].data);
  }

  const mode = payload.mode || "movies"; // movies | series | both
  const language = payload.language || "en"; // en | te
  const days = typeof payload.days === "number" ? payload.days : 120;
  const providers = Array.isArray(payload.providers) ? payload.providers : [];
  const withProviders = providers.length ? providers.join("|") : "";

  const minVotes = language === "te" ? 50 : 200;

  const movieParams = {
    region: "IN",
    with_original_language: language,
    with_watch_providers: withProviders,
    watch_region: "IN",
    sort_by: "vote_average.desc",
    "vote_count.gte": minVotes,
    "primary_release_date.gte": daysAgoISO(days),
    include_adult: "false",
    page: 1
  };

  const tvParams = {
    region: "IN",
    with_original_language: language,
    with_watch_providers: withProviders,
    watch_region: "IN",
    sort_by: "vote_average.desc",
    "vote_count.gte": minVotes,
    "first_air_date.gte": daysAgoISO(days),
    include_adult: "false",
    page: 1
  };

  let results = [];
  if (mode === "movies" || mode === "both") {
    const m = await tmdbGet("/discover/movie", movieParams, apiKey);
    results.push(
      ...(m?.results || []).map((r) => ({
        key: `movie:${r.id}`,
        id: r.id,
        mediaType: "movie",
        title: r.title || r.original_title || "Untitled",
        date: r.release_date || "",
        rating: r.vote_average ?? null,
        votes: r.vote_count ?? null,
        posterPath: r.poster_path || null
      }))
    );
  }
  if (mode === "series" || mode === "both") {
    const t = await tmdbGet("/discover/tv", tvParams, apiKey);
    results.push(
      ...(t?.results || []).map((r) => ({
        key: `tv:${r.id}`,
        id: r.id,
        mediaType: "tv",
        title: r.name || r.original_name || "Untitled",
        date: r.first_air_date || "",
        rating: r.vote_average ?? null,
        votes: r.vote_count ?? null,
        posterPath: r.poster_path || null
      }))
    );
  }

  results = uniqBy(results, (x) => x.key)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.votes ?? 0) - (a.votes ?? 0))
    .slice(0, 30); // keep some buffer before filtering watched

  const data = { ts: now, items: results };
  await chrome.storage.session.set({ [key]: { ts: now, data } });

  return await filterWatched(data);
}

async function filterWatched(data) {
  const watched = await getWatchedSet();
  return {
    ...data,
    items: (data.items || []).filter((it) => !watched.has(String(it.key)))
  };
}

