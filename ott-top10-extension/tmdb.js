export const TMDB_BASE = "https://api.themoviedb.org/3";

export const PROVIDERS_IN = [
  { id: 8, name: "Netflix" },
  { id: 9, name: "Prime Video" },
  { id: 119, name: "Amazon Prime Video (alt)" },
  { id: 337, name: "Disney+ Hotstar" },
  { id: 122, name: "Hotstar (alt)" },
  { id: 232, name: "ZEE5" },
  { id: 237, name: "SonyLIV" },
  { id: 220, name: "JioCinema" },
  { id: 121, name: "Voot" },
  { id: 315, name: "aha" }
];

export function daysAgoISO(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function uniqBy(items, keyFn) {
  const seen = new Set();
  const out = [];
  for (const it of items) {
    const k = keyFn(it);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(it);
  }
  return out;
}

export async function tmdbGet(path, params, apiKey) {
  const url = new URL(TMDB_BASE + path);
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v === undefined || v === null || v === "") return;
    url.searchParams.set(k, String(v));
  });
  const res = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json"
    }
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`TMDB error ${res.status}: ${txt || res.statusText}`);
  }
  return await res.json();
}

