// TokenStack - Content Script for accessing Local & Session Storage

// Listen for messages from the popup or background to access local storage.
// Guard against duplicate listeners when injected more than once into the same tab.
if (window.__tokenstackContentInjected) {
  // already listening
} else {
window.__tokenstackContentInjected = true;
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "getResourceOrigins") {
    try {
      const origins = new Set([location.origin]);
      for (const entry of performance.getEntriesByType("resource")) {
        try {
          const url = new URL(entry.name);
          if (url.protocol === "http:" || url.protocol === "https:") {
            origins.add(url.origin);
          }
        } catch (e) {
          // Ignore malformed resource URLs.
        }
      }
      sendResponse({ success: true, origins: Array.from(origins) });
    } catch (e) {
      sendResponse({ success: false, error: e.message });
    }
  }
  else if (request.action === "getLocalStorage") {
    const data = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      data[key] = localStorage.getItem(key);
    }
    sendResponse({ success: true, data: data });
  } 
  else if (request.action === "setLocalStorage") {
    try {
      localStorage.setItem(request.key, request.value);
      sendResponse({ success: true });
    } catch (e) {
      sendResponse({ success: false, error: e.message });
    }
  } 
  else if (request.action === "removeLocalStorage") {
    try {
      localStorage.removeItem(request.key);
      sendResponse({ success: true });
    } catch (e) {
      sendResponse({ success: false, error: e.message });
    }
  }
  else if (request.action === "clearLocalStorage") {
    try {
      localStorage.clear();
      sendResponse({ success: true });
    } catch (e) {
      sendResponse({ success: false, error: e.message });
    }
  }
  else if (request.action === "getSessionStorage") {
    const data = {};
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      data[key] = sessionStorage.getItem(key);
    }
    sendResponse({ success: true, data: data });
  }
  else if (request.action === "setSessionStorage") {
    try {
      sessionStorage.setItem(request.key, request.value);
      sendResponse({ success: true });
    } catch (e) {
      sendResponse({ success: false, error: e.message });
    }
  }
  else if (request.action === "removeSessionStorage") {
    try {
      sessionStorage.removeItem(request.key);
      sendResponse({ success: true });
    } catch (e) {
      sendResponse({ success: false, error: e.message });
    }
  }
  else if (request.action === "clearSessionStorage") {
    try {
      sessionStorage.clear();
      sendResponse({ success: true });
    } catch (e) {
      sendResponse({ success: false, error: e.message });
    }
  }

  return true;
});
}
