// SiteBlocker Background Service Worker
// Manages block/allow rules with persistence via chrome.storage.sync

const STORAGE_KEY = "siteblocker_rules";
const ALARM_PREFIX = "siteblocker_";

// Rule structure:
// {
//   id: string (unique),
//   hostname: string,
//   mode: "blocked" | "temp_allow",
//   blockUntil: number | null,      // timestamp ms, null = permanent block
//   allowUntil: number | null,      // timestamp ms for temp_allow
//   createdAt: number
// }

async function getRules() {
  return new Promise((resolve) => {
    chrome.storage.sync.get(STORAGE_KEY, (data) => {
      resolve(data[STORAGE_KEY] || []);
    });
  });
}

async function saveRules(rules) {
  return new Promise((resolve) => {
    chrome.storage.sync.set({ [STORAGE_KEY]: rules }, resolve);
  });
}

function normalizeHostname(input) {
  try {
    if (!input.startsWith("http")) input = "https://" + input;
    const url = new URL(input);
    return url.hostname.replace(/^www\./, "");
  } catch {
    return input.replace(/^www\./, "").split("/")[0];
  }
}

async function rebuildDNRRules() {
  const rules = await getRules();
  const now = Date.now();

  // Determine which hostnames are currently blocked
  const blocked = [];
  for (const rule of rules) {
    if (rule.mode === "blocked") {
      // Permanently blocked, or blocked until a future time
      if (rule.blockUntil === null || rule.blockUntil > now) {
        blocked.push(rule.hostname);
      }
    } else if (rule.mode === "temp_allow") {
      // In temp_allow, the site is allowed until allowUntil,
      // then blocked until blockUntil (or permanently)
      if (now >= rule.allowUntil) {
        // allow period expired — block it
        if (rule.blockUntil === null || rule.blockUntil > now) {
          blocked.push(rule.hostname);
        }
      }
      // else: currently allowed, don't block
    }
  }

  // Remove duplicate hostnames
  const uniqueBlocked = [...new Set(blocked)];

  // Build declarativeNetRequest rules
  const dnrRules = uniqueBlocked.map((hostname, index) => ({
    id: index + 1,
    priority: 1,
    action: { type: "redirect", redirect: { extensionPath: "/blocked.html" } },
    condition: {
      urlFilter: `||${hostname}`,
      resourceTypes: ["main_frame"]
    }
  }));

  // Get existing rule IDs to remove
  const existingRules = await chrome.declarativeNetRequest.getDynamicRules();
  const existingIds = existingRules.map((r) => r.id);

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: existingIds,
    addRules: dnrRules
  });
}

async function scheduleAlarms() {
  // Clear all existing siteblocker alarms
  const alarms = await chrome.alarms.getAll();
  for (const alarm of alarms) {
    if (alarm.name.startsWith(ALARM_PREFIX)) {
      await chrome.alarms.clear(alarm.name);
    }
  }

  const rules = await getRules();
  const now = Date.now();

  for (const rule of rules) {
    if (rule.mode === "temp_allow" && rule.allowUntil && rule.allowUntil > now) {
      chrome.alarms.create(`${ALARM_PREFIX}allow_end_${rule.id}`, {
        when: rule.allowUntil
      });
    }
    if (rule.blockUntil && rule.blockUntil > now) {
      chrome.alarms.create(`${ALARM_PREFIX}block_end_${rule.id}`, {
        when: rule.blockUntil
      });
    }
  }
}

async function cleanupExpiredRules() {
  const rules = await getRules();
  const now = Date.now();
  const active = rules.filter((rule) => {
    if (rule.blockUntil !== null && rule.blockUntil <= now && rule.mode !== "temp_allow") {
      return false; // block period ended, remove rule
    }
    if (rule.mode === "temp_allow" && rule.blockUntil !== null && rule.blockUntil <= now) {
      return false; // entire rule expired
    }
    return true;
  });

  if (active.length !== rules.length) {
    await saveRules(active);
  }
  return active;
}

async function refresh() {
  await cleanupExpiredRules();
  await rebuildDNRRules();
  await scheduleAlarms();
}

// On install / startup, restore state
chrome.runtime.onInstalled.addListener(refresh);
chrome.runtime.onStartup.addListener(refresh);

// Handle alarms
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (!alarm.name.startsWith(ALARM_PREFIX)) return;
  await refresh();
});

// Message handler for popup
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    if (msg.type === "GET_RULES") {
      const rules = await getRules();
      sendResponse({ rules });
    } else if (msg.type === "ADD_BLOCK") {
      const rules = await getRules();
      const hostname = normalizeHostname(msg.hostname);
      // Remove any existing rule for this hostname
      const filtered = rules.filter((r) => r.hostname !== hostname);
      filtered.push({
        id: Date.now().toString(),
        hostname,
        mode: "blocked",
        blockUntil: msg.durationMinutes ? Date.now() + msg.durationMinutes * 60000 : null,
        allowUntil: null,
        createdAt: Date.now()
      });
      await saveRules(filtered);
      await refresh();
      sendResponse({ ok: true });
    } else if (msg.type === "ADD_TEMP_ALLOW") {
      const rules = await getRules();
      const hostname = normalizeHostname(msg.hostname);
      const existing = rules.find((r) => r.hostname === hostname);
      const filtered = rules.filter((r) => r.hostname !== hostname);
      const allowUntil = Date.now() + msg.allowMinutes * 60000;
      // After allow period, block resumes. Use original blockUntil or null (permanent)
      const blockUntil = existing ? existing.blockUntil : null;
      filtered.push({
        id: Date.now().toString(),
        hostname,
        mode: "temp_allow",
        blockUntil,
        allowUntil,
        createdAt: existing ? existing.createdAt : Date.now()
      });
      await saveRules(filtered);
      await refresh();
      sendResponse({ ok: true });
    } else if (msg.type === "REMOVE_RULE") {
      const rules = await getRules();
      const filtered = rules.filter((r) => r.id !== msg.id);
      await saveRules(filtered);
      await refresh();
      sendResponse({ ok: true });
    } else if (msg.type === "GET_CURRENT_TAB_HOST") {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      let hostname = "";
      if (tab && tab.url) {
        try {
          hostname = new URL(tab.url).hostname.replace(/^www\./, "");
        } catch {}
      }
      sendResponse({ hostname });
    }
  })();
  return true; // keep channel open for async
});
