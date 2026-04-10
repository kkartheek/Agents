// Karpathy Tracker — Popup Script
// Reads from cached chrome.storage — no live fetch, instant display.

const STORAGE_KEY = "karpathy_data";
const SETTINGS_KEY = "karpathy_settings";

const LANG_COLORS = {
  Python: "#3572A5", JavaScript: "#f1e05a", TypeScript: "#2b7489",
  C: "#555555", "C++": "#f34b7d", Jupyter: "#DA5B0B",
  Shell: "#89e051", Go: "#00ADD8", Rust: "#dea584",
  HTML: "#e34c26", CSS: "#563d7c"
};

function $(id) { return document.getElementById(id); }

function fmtNum(n) {
  if (!n) return "0";
  if (n >= 1000000) return (n / 1000000).toFixed(1) + "M";
  if (n >= 1000) return (n / 1000).toFixed(1) + "K";
  return String(n);
}

function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  const diff = now - d;
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (mins < 60) return mins + "m ago";
  if (hours < 24) return hours + "h ago";
  if (days < 7) return days + "d ago";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function fmtFollowers(n) {
  return fmtNum(n) + " followers";
}

function escapeTxt(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// ── Tabs ────────────────────────────────────────────────────────────────────

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
    tab.classList.add("active");
    const content = document.getElementById("tab-" + tab.dataset.tab);
    if (content) content.classList.add("active");
  });
});

// ── Render Twitter ───────────────────────────────────────────────────────────

function renderTweet(t, rank) {
  const badges = [];
  if (rank === 0) badges.push('<span class="badge badge-hot">&#128293; Top</span>');
  if (t.isRetweet) badges.push('<span class="badge badge-rt">RT</span>');
  if (t.isQuote) badges.push('<span class="badge badge-qt">Quote</span>');

  return `
    <a class="tweet-card" href="${escapeTxt(t.url)}" target="_blank" rel="noopener">
      <div class="tweet-badge-row">
        ${badges.join("")}
        <span class="tweet-date">${fmtDate(t.createdAt)}</span>
      </div>
      <div class="tweet-text">${escapeTxt(t.text)}</div>
      <div class="tweet-metrics">
        <span class="metric"><span class="metric-icon">&#10084;</span>${fmtNum(t.likes)}</span>
        <span class="metric"><span class="metric-icon">&#128257;</span>${fmtNum(t.retweets)}</span>
        <span class="metric"><span class="metric-icon">&#128172;</span>${fmtNum(t.replies)}</span>
        ${t.impressions ? `<span class="metric"><span class="metric-icon">&#128065;</span>${fmtNum(t.impressions)}</span>` : ""}
      </div>
    </a>`;
}

function renderTwitter(twitter) {
  const noData = $("twitter-no-data");
  const errBanner = $("twitter-error");
  const profileStrip = $("profile-strip");

  if (!twitter) {
    noData.style.display = "flex";
    return;
  }

  if (twitter.fetchError && !twitter.user) {
    errBanner.style.display = "block";
    errBanner.textContent = "Twitter error: " + twitter.fetchError;
    noData.style.display = "flex";
    return;
  }

  if (twitter.fetchError) {
    errBanner.style.display = "block";
    errBanner.textContent = "Refresh error: " + twitter.fetchError + " (showing cached data)";
  }

  if (twitter.user) {
    profileStrip.style.display = "flex";
    $("tw-avatar").src = twitter.user.avatar || "icons/icon48.png";
    $("tw-name").textContent = twitter.user.name || "Andrej Karpathy";
    $("tw-handle").textContent = "@" + twitter.user.handle;
    $("tw-followers").textContent = fmtFollowers(twitter.user.followers);
  }

  const trending = $("trending-list");
  const latest = $("latest-list");

  if (twitter.trending && twitter.trending.length) {
    trending.innerHTML = twitter.trending.map((t, i) => renderTweet(t, i)).join("");
  } else {
    trending.innerHTML = '<div class="empty-state">No tweets yet</div>';
  }

  if (twitter.latest && twitter.latest.length) {
    latest.innerHTML = twitter.latest.map((t) => renderTweet(t, -1)).join("");
  }
}

// ── Render GitHub ────────────────────────────────────────────────────────────

function renderRepo(r, rank) {
  const color = LANG_COLORS[r.language] || "#8b949e";
  const langDot = r.language
    ? `<span class="lang-dot" style="background:${color}"></span><span>${escapeTxt(r.language)}</span>`
    : "";
  const updated = fmtDate(r.updatedAt);

  return `
    <a class="repo-card" href="${escapeTxt(r.url)}" target="_blank" rel="noopener">
      <div class="repo-header">
        <span class="repo-name">${escapeTxt(r.name)}</span>
        <span class="repo-rank">#${rank + 1}</span>
      </div>
      ${r.description ? `<div class="repo-desc">${escapeTxt(r.description)}</div>` : ""}
      <div class="repo-meta">
        <span class="repo-stat">&#11088; ${fmtNum(r.stars)}</span>
        <span class="repo-stat">&#128279; ${fmtNum(r.forks)}</span>
        <span class="repo-stat">${langDot}</span>
        ${updated ? `<span class="repo-stat" style="margin-left:auto;color:#94a3b8">${updated}</span>` : ""}
      </div>
    </a>`;
}

function renderGitHub(github) {
  const noData = $("github-no-data");
  const list = $("github-list");

  if (!github || !github.length) {
    noData.style.display = "flex";
    return;
  }

  list.innerHTML = github.map((r, i) => renderRepo(r, i)).join("");
}

// ── Load & render ────────────────────────────────────────────────────────────

function loadAndRender() {
  chrome.storage.local.get([STORAGE_KEY, SETTINGS_KEY], (data) => {
    const d = data[STORAGE_KEY] || {};
    const settings = data[SETTINGS_KEY] || {};

    // Last updated
    $("last-updated").textContent = d.lastUpdated
      ? "Updated " + fmtDate(new Date(d.lastUpdated).toISOString())
      : "Not yet fetched";

    // Token notice
    if (!settings.bearerToken) {
      $("notice-no-token").style.display = "flex";
    }

    renderTwitter(d.twitter || null);
    renderGitHub(d.github || null);
  });
}

// ── Buttons ──────────────────────────────────────────────────────────────────

$("btn-refresh").addEventListener("click", () => {
  const btn = $("btn-refresh");
  btn.classList.add("spinning");
  btn.disabled = true;
  chrome.runtime.sendMessage({ type: "REFRESH" }, () => {
    setTimeout(() => {
      btn.classList.remove("spinning");
      btn.disabled = false;
      loadAndRender();
    }, 2500);
  });
});

$("btn-settings").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

const noTokenBtn = $("btn-setup");
if (noTokenBtn) {
  noTokenBtn.addEventListener("click", () => chrome.runtime.openOptionsPage());
}

const setup2 = $("btn-setup-2");
if (setup2) {
  setup2.addEventListener("click", () => chrome.runtime.openOptionsPage());
}

loadAndRender();
