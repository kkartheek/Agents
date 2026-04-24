const STORAGE_KEYS = {
  modelName: "ollamaModel",
  frequencyMinutes: "frequencyMinutes",
  enabled: "enabled",
  lastAssessment: "lastAssessment"
};

const DEFAULTS = {
  frequencyMinutes: 5,
  enabled: false
};

const ALARM_NAME = "memory-monitor-cycle";

function levelToColor(level) {
  switch ((level || "").toLowerCase()) {
    case "good":
      return "#22c55e"; // green
    case "moderate":
      return "#eab308"; // yellow
    case "medium":
      return "#f97316"; // orange
    case "high":
      return "#ef4444"; // red
    default:
      return "#64748b"; // slate
  }
}

async function getSettings() {
  const res = await chrome.storage.sync.get([
    STORAGE_KEYS.modelName,
    STORAGE_KEYS.frequencyMinutes,
    STORAGE_KEYS.enabled
  ]);
  return {
    modelName: res[STORAGE_KEYS.modelName] || "",
    frequencyMinutes:
      typeof res[STORAGE_KEYS.frequencyMinutes] === "number"
        ? res[STORAGE_KEYS.frequencyMinutes]
        : DEFAULTS.frequencyMinutes,
    enabled:
      typeof res[STORAGE_KEYS.enabled] === "boolean"
        ? res[STORAGE_KEYS.enabled]
        : DEFAULTS.enabled
  };
}

async function setEnabled(enabled) {
  await chrome.storage.sync.set({ [STORAGE_KEYS.enabled]: enabled });
  if (enabled) {
    const { frequencyMinutes } = await getSettings();
    await scheduleAlarm(frequencyMinutes);
  } else {
    await chrome.alarms.clear(ALARM_NAME);
  }
}

async function scheduleAlarm(frequencyMinutes) {
  const period = Math.max(1, Number(frequencyMinutes) || DEFAULTS.frequencyMinutes);
  await chrome.alarms.clear(ALARM_NAME);
  await chrome.alarms.create(ALARM_NAME, { periodInMinutes: period });
}

async function setBadgeFromAssessment(assessment) {
  const level = assessment?.usage?.level || assessment?.level || "";
  const color = levelToColor(level);
  const percent =
    typeof assessment?.usage?.chromePercent === "number"
      ? assessment.usage.chromePercent
      : typeof assessment?.chromePercent === "number"
        ? assessment.chromePercent
        : null;

  await chrome.action.setBadgeBackgroundColor({ color });
  await chrome.action.setBadgeText({
    text: percent == null ? "" : `${Math.round(percent)}%`
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// -------------------------
// Tool functions (as requested)
// -------------------------

async function chrome_usage() {
  if (!chrome.processes) {
    // chrome.processes is restricted to ChromeOS or Dev channel.
    // Fallback: estimate Chrome usage as 50% of used system memory.
    const info = await chrome.system.memory.getInfo();
    const usedBytes = info.capacity - info.availableCapacity;
    const chromeMemoryBytes = usedBytes * 0.5;
    const chromeMemoryMB = chromeMemoryBytes / (1024 * 1024);
    return {
      chromeMemoryBytes,
      chromeMemoryMB: Number(chromeMemoryMB.toFixed(2)),
      _fallback: true
    };
  }

  const processInfo = await chrome.processes.getProcessInfo([], true);
  // privateMemory is documented in KB. Some processes may not report it; treat missing as 0.
  const chromePrivateKB = Object.values(processInfo).reduce((acc, p) => {
    const kb = typeof p?.privateMemory === "number" ? p.privateMemory : 0;
    return acc + kb;
  }, 0);

  const chromeMemoryBytes = chromePrivateKB * 1024;
  const chromeMemoryMB = chromeMemoryBytes / (1024 * 1024);
  return {
    chromeMemoryBytes,
    chromeMemoryMB: Number(chromeMemoryMB.toFixed(2))
  };
}

async function usage_assessment({ chromeMemoryBytes }) {
  const info = await chrome.system.memory.getInfo();
  const totalSystemMemoryBytes = Number(info?.capacity) || 0;

  const chromePercent =
    totalSystemMemoryBytes > 0 ? (chromeMemoryBytes / totalSystemMemoryBytes) * 100 : 0;

  let level = "good";
  if (chromePercent >= 75) level = "high";
  else if (chromePercent >= 50) level = "medium";
  else if (chromePercent >= 25) level = "moderate";

  return {
    totalSystemMemoryBytes,
    chromePercent: Number(chromePercent.toFixed(2)),
    level
  };
}

const TOOL_IMPL = {
  chrome_usage,
  usage_assessment
};

const OLLAMA_ENDPOINT = "http://127.0.0.1:11434/api/chat";

function buildTools() {
  return [
    {
      type: "function",
      function: {
        name: "chrome_usage",
        description:
          "Reads Chrome memory usage (sum of all Chrome processes private memory) and returns JSON.",
        parameters: { type: "object", properties: {} }
      }
    },
    {
      type: "function",
      function: {
        name: "usage_assessment",
        description:
          "Reads total system memory and divides Chrome memory usage by it. Returns a level: good (<25%), moderate (<50%), medium (<75%), high (>=75%).",
        parameters: {
          type: "object",
          properties: {
            chromeMemoryBytes: { type: "number", description: "Chrome memory usage in bytes." }
          },
          required: ["chromeMemoryBytes"]
        }
      }
    }
  ];
}

function extractFunctionCall(candidate) {
  const toolCalls = candidate?.message?.tool_calls || [];
  if (toolCalls.length > 0 && toolCalls[0].function?.name) {
    return toolCalls[0].function;
  }
  return null;
}

function extractText(candidate) {
  return (candidate?.message?.content || "").trim();
}

async function callOllama({ modelName, messages }) {
  const resp = await fetch(OLLAMA_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: modelName,
      messages,
      tools: buildTools(),
      stream: false,
      options: { temperature: 0.2 }
    })
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`Ollama API error: HTTP ${resp.status} ${text}`);
  }

  return await resp.json();
}

async function runCycle({ triggeredBy = "alarm" } = {}) {
  const { modelName } = await getSettings();
  if (!modelName) {
    const assessment = {
      ok: false,
      error: "Missing Ollama model name. Set it in Options.",
      triggeredBy,
      timestamp: new Date().toISOString()
    };
    await chrome.storage.local.set({ [STORAGE_KEYS.lastAssessment]: assessment });
    await setBadgeFromAssessment(null);
    return assessment;
  }

  const messages = [
    {
      role: "user",
      content:
        "You are a monitoring agent. Follow this exact tool-calling sequence:\n" +
        "1) Call chrome_usage.\n" +
        "2) After you receive its JSON result, call usage_assessment using chromeMemoryBytes from step 1.\n" +
        "3) After you receive usage_assessment JSON, respond with a short final answer that includes ONLY:\n" +
        "- level (one of good/moderate/medium/high)\n" +
        "- a one-sentence explanation\n" +
        "Do not call any more tools after step 2."
    }
  ];

  let chromeUsageResult = null;
  let usageResult = null;
  let finalText = "";

  for (let i = 0; i < 6; i++) {
    const out = await callOllama({ modelName, messages });
    const candidate = out; // Ollama root response
    const fnCall = extractFunctionCall(candidate);

    if (fnCall?.name) {
      const impl = TOOL_IMPL[fnCall.name];
      if (!impl) throw new Error(`Unknown tool: ${fnCall.name}`);

      let args = {};
      try {
        args = typeof fnCall.arguments === "string" ? JSON.parse(fnCall.arguments) : fnCall.arguments || {};
      } catch (e) {}

      const result = await impl(args);

      if (fnCall.name === "chrome_usage") chromeUsageResult = result;
      if (fnCall.name === "usage_assessment") usageResult = result;

      // Append assistant's tool selection
      messages.push(candidate.message);
      // Append tool's result
      messages.push({
        role: "tool",
        content: JSON.stringify(result),
        name: fnCall.name
      });

      await sleep(50);
      continue;
    }

    finalText = extractText(candidate);
    break;
  }

  const assessment = {
    ok: Boolean(chromeUsageResult && usageResult),
    triggeredBy,
    timestamp: new Date().toISOString(),
    chrome: chromeUsageResult,
    usage: usageResult,
    finalText
  };

  await chrome.storage.local.set({ [STORAGE_KEYS.lastAssessment]: assessment });
  await setBadgeFromAssessment(assessment);
  return assessment;
}

chrome.runtime.onInstalled.addListener(async () => {
  const { enabled, frequencyMinutes } = await getSettings();
  if (enabled) await scheduleAlarm(frequencyMinutes);
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm?.name !== ALARM_NAME) return;
  const { enabled } = await getSettings();
  if (!enabled) return;
  try {
    await runCycle({ triggeredBy: "alarm" });
  } catch (e) {
    const assessment = {
      ok: false,
      error: String(e?.message || e),
      triggeredBy: "alarm",
      timestamp: new Date().toISOString()
    };
    await chrome.storage.local.set({ [STORAGE_KEYS.lastAssessment]: assessment });
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    try {
      if (msg?.type === "runOnce") {
        const assessment = await runCycle({ triggeredBy: "manual" });
        sendResponse({ ok: true, assessment });
        return;
      }
      if (msg?.type === "setFrequency") {
        const minutes = Math.max(1, Number(msg?.minutes) || DEFAULTS.frequencyMinutes);
        await chrome.storage.sync.set({ [STORAGE_KEYS.frequencyMinutes]: minutes });
        const { enabled } = await getSettings();
        if (enabled) await scheduleAlarm(minutes);
        sendResponse({ ok: true });
        return;
      }
      if (msg?.type === "setEnabled") {
        await setEnabled(Boolean(msg?.enabled));
        sendResponse({ ok: true });
        return;
      }
      if (msg?.type === "getStatus") {
        const settings = await getSettings();
        const local = await chrome.storage.local.get([STORAGE_KEYS.lastAssessment]);
        sendResponse({
          ok: true,
          settings,
          lastAssessment: local[STORAGE_KEYS.lastAssessment] || null
        });
        return;
      }
      sendResponse({ ok: false, error: "Unknown message" });
    } catch (e) {
      sendResponse({ ok: false, error: String(e?.message || e) });
    }
  })();
  return true;
});

