// TokenStack - Background Service Worker

chrome.runtime.onInstalled.addListener(() => {
  console.log("TokenStack installed.");
  // Initialize default options if needed
  chrome.storage.local.get(['theme', 'confirmBeforeDelete'], (result) => {
    if (Object.keys(result).length === 0) {
      chrome.storage.local.set({
        theme: 'auto',
        confirmBeforeDelete: true,
        autoRefresh: false
      });
    }
  });
});

// Listener for messages from popup or content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "getActiveTab") {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      sendResponse({ tab: tabs[0] });
    });
    return true; // Keep message channel open for async response
  }
});
