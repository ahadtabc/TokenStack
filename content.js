// DataHeist - Content Script for accessing Local Storage

// Listen for messages from the popup or background to access local storage
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "getLocalStorage") {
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

  return true;
});
