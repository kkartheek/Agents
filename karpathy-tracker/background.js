// Karpathy Tracker — Background Service Worker
// Fetches data on install/startup and every 30 minutes via alarms.
// Popup reads from cache only — zero fetch cost on open.

const ALARM_NAME = "karpathy_refresh";
const REFRESH_INTERVAL_MIN = 30;
const GITHUB_USER = "karpathy";
const TWITTER_HANDLE = "karpathy";
const TWITTER_USER_ID = "33836629"; // Andrej Karpathy — hardcoded to skip user-lookup API call
const STORAGE_KEY = "karpathy_data";
const SETTINGS_KEY = "karpathy_settings";

// ── GitHub ──────────────────────────────────────────────────────────────────

async function fetchGitHub() {
  try {
    const res = await fetch(
      `https://api.github.com/users/${GITHUB_USER}/repos?sort=stars&per_page=20&type=public`,
      { headers: { Accept: "application/vnd.github+json" } }
    );
    if (!res.ok) throw new Error(`GitHub ${res.status}`);
    const repos = await res.json();
    return repos
      .filter((r) => !r.fork)
      .sort((a, b) => b.stargazers_count - a.stargazers_count)
      .slice(0, 12)
      .map((r) => ({
        name: r.name,
        description: r.description || "",
        stars: r.stargazers_count,
        forks: r.forks_count,
        language: r.language || "",
        url: r.html_url,
        updatedAt: r.pushed_at
      }));
  } catch (e) {
    return null;
  }
}

// ── Twitter / X ──────────────────────────────────────────────────────────────

// Explains API tier errors in plain language
function explainTwitterError(status) {
  if (status === 401) return "Invalid Bearer Token — check your token in Settings.";
  if (status === 402) return "Your Twitter API plan does not allow reading tweets. The Basic plan ($100/mo) or higher is required. GitHub data is fully functional.";
  if (status === 403) return "Forbidden — your token may be missing read permissions. Check the Developer Portal for app scopes.";
  if (status === 429) return "Twitter rate limit reached — will retry on next refresh.";
  if (status === 503) return "Twitter API is temporarily unavailable. Will retry.";
  return `Twitter API error (HTTP ${status}).`;
}

async function fetchTwitterTimeline(bearerToken) {
  // Use hardcoded user ID — skips the user-lookup endpoint which also requires paid access
  const params = new URLSearchParams({
    max_results: "100",
    "tweet.fields": "public_metrics,created_at,referenced_tweets,text",
    exclude: "replies"
  });

  const res = await fetch(
    `https://api.twitter.com/2/users/${TWITTER_USER_ID}/tweets?${params}`,
    { headers: { Authorization: `Bearer ${bearerToken}` } }
  );

  if (!res.ok) {
    const errMsg = explainTwitterError(res.status);
    throw new Error(errMsg);
  }

  return res.json();
}

async function fetchTwitterUserProfile(bearerToken) {
  // This endpoint requires Basic tier — gracefully skip if it fails
  try {
    const res = await fetch(
      `https://api.twitter.com/2/users/${TWITTER_USER_ID}?user.fields=profile_image_url,name,description,public_metrics`,
      { headers: { Authorization: `Bearer ${bearerToken}` } }
    );
    if (!res.ok) return null; // silently skip — profile is optional
    const json = await res.json();
    return json.data || null;
  } catch {
    return null;
  }
}

async function fetchTwitter(bearerToken) {
  try {
    // Fetch profile and timeline concurrently — profile failure is non-fatal
    const [profileData, timelineJson] = await Promise.all([
      fetchTwitterUserProfile(bearerToken),
      fetchTwitterTimeline(bearerToken)
    ]);

    const tweets = (timelineJson.data || []).map((t) => {
      const metrics = t.public_metrics || {};
      const engagement =
        (metrics.like_count || 0) +
        (metrics.retweet_count || 0) * 2 +
        (metrics.reply_count || 0);
      const isRetweet = (t.referenced_tweets || []).some((r) => r.type === "retweeted");
      const isQuote = (t.referenced_tweets || []).some((r) => r.type === "quoted");
      return {
        id: t.id,
        text: t.text,
        likes: metrics.like_count || 0,
        retweets: metrics.retweet_count || 0,
        replies: metrics.reply_count || 0,
        impressions: metrics.impression_count || 0,
        engagement,
        createdAt: t.created_at,
        isRetweet,
        isQuote,
        url: `https://twitter.com/${TWITTER_HANDLE}/status/${t.id}`
      };
    });

    const sorted = [...tweets].sort((a, b) => b.engagement - a.engagement);

    const user = profileData
      ? {
          name: profileData.name,
          handle: TWITTER_HANDLE,
          avatar: profileData.profile_image_url
            ? profileData.profile_image_url.replace("_normal", "_bigger")
            : "",
          followers: profileData.public_metrics
            ? profileData.public_metrics.followers_count
            : 0,
          description: profileData.description || ""
        }
      : {
          name: "Andrej Karpathy",
          handle: TWITTER_HANDLE,
          avatar: "",
          followers: 0,
          description: ""
        };

    return {
      user,
      trending: sorted.slice(0, 5),
      latest: tweets.slice(0, 10)
    };
  } catch (e) {
    return { error: e.message };
  }
}

// ── Main refresh ─────────────────────────────────────────────────────────────

async function refresh() {
  const settings = await new Promise((resolve) =>
    chrome.storage.local.get(SETTINGS_KEY, (d) => resolve(d[SETTINGS_KEY] || {}))
  );

  const existing = await new Promise((resolve) =>
    chrome.storage.local.get(STORAGE_KEY, (d) => resolve(d[STORAGE_KEY] || {}))
  );

  // GitHub always works — fetch unconditionally
  const [github, twitterResult] = await Promise.all([
    fetchGitHub(),
    settings.bearerToken ? fetchTwitter(settings.bearerToken) : Promise.resolve(null)
  ]);

  let twitter = existing.twitter || null;
  if (twitterResult !== null) {
    if (!twitterResult.error) {
      twitter = twitterResult;
    } else {
      // Preserve last good tweet data, surface the error message
      twitter = { ...(twitter || {}), fetchError: twitterResult.error };
    }
  }

  const data = {
    github: github || existing.github || null,
    twitter,
    lastUpdated: Date.now()
  };

  chrome.storage.local.set({ [STORAGE_KEY]: data });
}

// ── Lifecycle ────────────────────────────────────────────────────────────────

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create(ALARM_NAME, {
    delayInMinutes: 0.1,
    periodInMinutes: REFRESH_INTERVAL_MIN
  });
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(ALARM_NAME, {
    delayInMinutes: 0.5,
    periodInMinutes: REFRESH_INTERVAL_MIN
  });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) refresh();
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "REFRESH") {
    refresh().then(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg.type === "GET_DATA") {
    chrome.storage.local.get(STORAGE_KEY, (d) => sendResponse(d[STORAGE_KEY] || {}));
    return true;
  }
});
