chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "OPEN_IRCTC_HOME") {
    chrome.tabs.create({ url: "https://www.irctc.co.in/nget/train-search" }, () => {
      sendResponse({ ok: true });
    });
    return true;
  }

  if (message?.type === "START_AGENT") {
    chrome.storage.local.set({ agentEnabled: true }, () => {
      chrome.tabs.create({ url: "https://www.irctc.co.in/nget/train-search" }, () => {
        sendResponse({ ok: true });
      });
    });
    return true;
  }

  if (message?.type === "STOP_AGENT") {
    chrome.storage.local.set({ agentEnabled: false }, () => {
      sendResponse({ ok: true });
    });
    return true;
  }

  sendResponse({ ok: false, error: "Unsupported action." });
  return false;
});
