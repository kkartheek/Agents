// SiteBlocker Popup Script

let selectedBlockMin = null;
let selectedAllowMin = null;

function $(id) { return document.getElementById(id); }

// Tab switching
document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
    tab.classList.add("active");
    $(`tab-${tab.dataset.tab}`).classList.add("active");
    if (tab.dataset.tab === "list") renderRules();
  });
});

// Duration buttons — Block tab
document.querySelectorAll(".dur-btn:not(.allow-dur-btn)").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".dur-btn:not(.allow-dur-btn)").forEach((b) => b.classList.remove("selected"));
    btn.classList.add("selected");
    selectedBlockMin = parseInt(btn.dataset.min);
    $("block-custom-min").value = "";
  });
});

// Duration buttons — Allow tab
document.querySelectorAll(".allow-dur-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".allow-dur-btn").forEach((b) => b.classList.remove("selected"));
    btn.classList.add("selected");
    selectedAllowMin = parseInt(btn.dataset.min);
    $("allow-custom-min").value = "";
  });
});

// Custom input clears button selection
$("block-custom-min").addEventListener("input", () => {
  document.querySelectorAll(".dur-btn:not(.allow-dur-btn)").forEach((b) => b.classList.remove("selected"));
  selectedBlockMin = null;
});

$("allow-custom-min").addEventListener("input", () => {
  document.querySelectorAll(".allow-dur-btn").forEach((b) => b.classList.remove("selected"));
  selectedAllowMin = null;
});

// Fill current tab hostname
$("btn-use-current-block").addEventListener("click", async () => {
  const { hostname } = await sendMessage({ type: "GET_CURRENT_TAB_HOST" });
  if (hostname) $("block-hostname").value = hostname;
});

$("btn-use-current-allow").addEventListener("click", async () => {
  const { hostname } = await sendMessage({ type: "GET_CURRENT_TAB_HOST" });
  if (hostname) $("allow-hostname").value = hostname;
});

// Block action
$("btn-block").addEventListener("click", async () => {
  const hostname = $("block-hostname").value.trim();
  if (!hostname) return showMessage("block-message", "Please enter a website.", "error");

  const customMin = parseInt($("block-custom-min").value);
  let durationMinutes = selectedBlockMin;
  if (!isNaN(customMin) && customMin > 0) durationMinutes = customMin;
  if (durationMinutes === null) return showMessage("block-message", "Please select a duration.", "error");

  await sendMessage({
    type: "ADD_BLOCK",
    hostname,
    durationMinutes: durationMinutes === 0 ? null : durationMinutes
  });
  showMessage("block-message", `✓ Blocked ${hostname}`, "success");
  $("block-hostname").value = "";
  selectedBlockMin = null;
  document.querySelectorAll(".dur-btn:not(.allow-dur-btn)").forEach((b) => b.classList.remove("selected"));
});

// Allow action
$("btn-allow").addEventListener("click", async () => {
  const hostname = $("allow-hostname").value.trim();
  if (!hostname) return showMessage("allow-message", "Please enter a website.", "error");

  const customMin = parseInt($("allow-custom-min").value);
  let allowMinutes = selectedAllowMin;
  if (!isNaN(customMin) && customMin > 0) allowMinutes = customMin;
  if (!allowMinutes) return showMessage("allow-message", "Please select allow duration.", "error");

  await sendMessage({ type: "ADD_TEMP_ALLOW", hostname, allowMinutes });
  showMessage("allow-message", `✓ ${hostname} allowed for ${formatMin(allowMinutes)}`, "success");
  $("allow-hostname").value = "";
  selectedAllowMin = null;
  document.querySelectorAll(".allow-dur-btn").forEach((b) => b.classList.remove("selected"));
});

// Render rules list
async function renderRules() {
  const { rules } = await sendMessage({ type: "GET_RULES" });
  const container = $("rules-list");
  if (!rules || rules.length === 0) {
    container.innerHTML = '<div class="empty-state">No active rules</div>';
    return;
  }

  const now = Date.now();
  container.innerHTML = "";

  for (const rule of rules) {
    const card = document.createElement("div");
    card.className = "rule-card";

    const isAllowing = rule.mode === "temp_allow" && rule.allowUntil && rule.allowUntil > now;
    const isPermanent = rule.blockUntil === null;

    let badgeClass = "badge-blocked";
    let badgeLabel = "Blocked";
    if (isPermanent && !isAllowing) { badgeClass = "badge-permanent"; badgeLabel = "Permanent"; }
    if (isAllowing) { badgeClass = "badge-allow"; badgeLabel = "Allowed"; }

    let metaText = "";
    if (isAllowing) {
      metaText = `Allowed until ${formatTime(rule.allowUntil)}, then blocked ${rule.blockUntil ? `until ${formatTime(rule.blockUntil)}` : "permanently"}`;
    } else if (isPermanent) {
      metaText = "Blocked permanently";
    } else {
      metaText = `Blocked until ${formatTime(rule.blockUntil)}`;
    }

    card.innerHTML = `
      <div class="rule-card-header">
        <span class="rule-hostname">${escapeHtml(rule.hostname)}</span>
        <span class="rule-badge ${badgeClass}">${badgeLabel}</span>
      </div>
      <div class="rule-meta">${metaText}</div>
      <div class="rule-actions">
        ${!isAllowing ? `<button class="btn-allow-temp" data-id="${rule.id}" data-host="${escapeHtml(rule.hostname)}">Allow 15m</button>` : ""}
        <button class="btn-remove" data-id="${rule.id}">Remove</button>
      </div>
    `;

    container.appendChild(card);
  }

  // Quick allow 15m from list
  container.querySelectorAll(".btn-allow-temp").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await sendMessage({ type: "ADD_TEMP_ALLOW", hostname: btn.dataset.host, allowMinutes: 15 });
      renderRules();
    });
  });

  container.querySelectorAll(".btn-remove").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await sendMessage({ type: "REMOVE_RULE", id: btn.dataset.id });
      renderRules();
    });
  });
}

// Helpers
function sendMessage(msg) {
  return new Promise((resolve) => chrome.runtime.sendMessage(msg, resolve));
}

function showMessage(id, text, type) {
  const el = $(id);
  el.textContent = text;
  el.className = "message " + type;
  setTimeout(() => { el.textContent = ""; el.className = "message"; }, 3000);
}

function formatMin(min) {
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function escapeHtml(str) {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
