const SETTINGS_KEY = "karpathy_settings";

function $(id) { return document.getElementById(id); }

// Load saved settings
chrome.storage.local.get(SETTINGS_KEY, (data) => {
  const s = data[SETTINGS_KEY] || {};
  if (s.bearerToken) $("bearer-token").value = s.bearerToken;
  if (s.refreshInterval) $("refresh-interval").value = s.refreshInterval;
});

// Show/hide token
$("btn-toggle-vis").addEventListener("click", () => {
  const inp = $("bearer-token");
  const btn = $("btn-toggle-vis");
  if (inp.type === "password") {
    inp.type = "text";
    btn.textContent = "Hide";
  } else {
    inp.type = "password";
    btn.textContent = "Show";
  }
});

// Save settings
$("btn-save").addEventListener("click", () => {
  const bearerToken = $("bearer-token").value.trim();
  const refreshInterval = parseInt($("refresh-interval").value) || 30;
  const btn = $("btn-save");
  const status = $("save-status");

  if (bearerToken && bearerToken.length < 20) {
    $("token-status").textContent = "Token looks too short — double-check it.";
    $("token-status").className = "field-hint error";
    return;
  }

  btn.disabled = true;
  btn.textContent = "Saving...";

  const settings = { bearerToken, refreshInterval };
  chrome.storage.local.set({ [SETTINGS_KEY]: settings }, () => {
    // Trigger a background refresh with new settings
    chrome.runtime.sendMessage({ type: "REFRESH" }, () => {
      btn.disabled = false;
      btn.textContent = "Save & Refresh";
      status.textContent = "Saved! Fetching data...";
      $("token-status").textContent = bearerToken ? "Token saved." : "";
      $("token-status").className = "field-hint success";
      setTimeout(() => { status.textContent = ""; }, 4000);
    });
  });
});
