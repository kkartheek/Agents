function fmtTime(iso) {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString();
  } catch {
    return "—";
  }
}

function levelMeta(level) {
  const l = (level || "").toLowerCase();
  if (l === "good") return { label: "Good", color: "#22c55e" };
  if (l === "moderate") return { label: "Moderate", color: "#eab308" };
  if (l === "medium") return { label: "Medium", color: "#f97316" };
  if (l === "high") return { label: "High", color: "#ef4444" };
  return { label: "Unknown", color: "#64748b" };
}

function send(msg) {
  return new Promise((resolve) => chrome.runtime.sendMessage(msg, resolve));
}

async function refresh() {
  const status = await send({ type: "getStatus" });
  if (!status?.ok) return renderError(status?.error || "Failed to load status.");

  const { settings, lastAssessment } = status;
  const enabled = Boolean(settings?.enabled);
  const modelName = (settings?.modelName || "").trim();

  // UI controls
  const frequency = document.getElementById("frequency");
  frequency.value = String(settings?.frequencyMinutes || 5);

  const toggleBtn = document.getElementById("toggleBtn");
  toggleBtn.textContent = enabled ? "Stop" : "Start";

  // Status display
  const errorText = document.getElementById("errorText");
  errorText.textContent = "";

  const level = lastAssessment?.usage?.level || "";
  const meta = levelMeta(level);

  const levelPill = document.getElementById("levelPill");
  levelPill.textContent = meta.label;
  levelPill.style.borderColor = meta.color;
  levelPill.style.color = meta.color;

  const percent =
    typeof lastAssessment?.usage?.chromePercent === "number"
      ? lastAssessment.usage.chromePercent
      : null;
  document.getElementById("percentText").textContent =
    percent == null ? "—" : `${Math.round(percent)}%`;

  document.getElementById("lastUpdated").textContent = lastAssessment?.timestamp
    ? fmtTime(lastAssessment.timestamp)
    : "—";

  const detailText = document.getElementById("detailText");
  if (!modelName) {
    detailText.textContent = "Set your Ollama model in Options.";
  } else if (!lastAssessment) {
    detailText.textContent = enabled
      ? "Monitoring is running. Waiting for first update…"
      : "Ready. Click Run now or Start.";
  } else if (lastAssessment?.ok === false) {
    detailText.textContent = lastAssessment?.error || "Last run failed.";
  } else {
    const chromeMB = lastAssessment?.chrome?.chromeMemoryMB;
    const totalGB = lastAssessment?.usage?.totalSystemMemoryBytes
      ? lastAssessment.usage.totalSystemMemoryBytes / (1024 * 1024 * 1024)
      : null;
    const parts = [];
    if (typeof chromeMB === "number") parts.push(`Chrome: ${chromeMB.toFixed(2)} MB`);
    if (typeof totalGB === "number") parts.push(`System: ${totalGB.toFixed(1)} GB`);
    detailText.textContent = parts.join(" • ") || "—";
  }

  document.getElementById("finalText").textContent = lastAssessment?.finalText || "";
}

function renderError(msg) {
  document.getElementById("errorText").textContent = msg;
}

async function init() {
  document.getElementById("openOptions").addEventListener("click", async (e) => {
    e.preventDefault();
    await chrome.runtime.openOptionsPage();
  });

  document.getElementById("frequency").addEventListener("change", async (e) => {
    const minutes = Number(e.target.value);
    const res = await send({ type: "setFrequency", minutes });
    if (!res?.ok) renderError(res?.error || "Failed to set frequency.");
    await refresh();
  });

  document.getElementById("toggleBtn").addEventListener("click", async () => {
    const status = await send({ type: "getStatus" });
    const enabledNow = Boolean(status?.settings?.enabled);
    const res = await send({ type: "setEnabled", enabled: !enabledNow });
    if (!res?.ok) renderError(res?.error || "Failed to toggle.");
    await refresh();
  });

  document.getElementById("runOnceBtn").addEventListener("click", async () => {
    document.getElementById("errorText").textContent = "";
    const res = await send({ type: "runOnce" });
    if (!res?.ok) renderError(res?.error || "Run failed.");
    await refresh();
  });

  await refresh();
}

init().catch((e) => renderError(String(e?.message || e)));

