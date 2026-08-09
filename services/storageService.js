// DataHeist - Storage Service

export class StorageService {
  /**
   * Get all cookies for a specific URL
   */
  static async getCookies(url) {
    return new Promise((resolve) => {
      chrome.cookies.getAll({ url: url }, (cookies) => {
        resolve(cookies || []);
      });
    });
  }

  /**
   * Set a cookie
   */
  static async setCookie(cookieData) {
    return new Promise((resolve, reject) => {
      chrome.cookies.set(cookieData, (cookie) => {
        if (chrome.runtime.lastError) {
          reject(chrome.runtime.lastError);
        } else {
          resolve(cookie);
        }
      });
    });
  }

  /**
   * Delete a cookie
   */
  static async deleteCookie(url, name) {
    return new Promise((resolve) => {
      chrome.cookies.remove({ url: url, name: name }, (details) => {
        resolve(details);
      });
    });
  }

  /**
   * Get all local storage data from the active tab using content script
   */
  static async getLocalStorage(tabId) {
    return new Promise((resolve) => {
      chrome.tabs.sendMessage(tabId, { action: "getLocalStorage" }, (response) => {
        if (chrome.runtime.lastError) {
          // Content script might not be injected yet
          this.injectContentScript(tabId).then(() => {
            chrome.tabs.sendMessage(tabId, { action: "getLocalStorage" }, (retryResponse) => {
              resolve((retryResponse && retryResponse.data) ? retryResponse.data : {});
            });
          });
        } else {
          resolve((response && response.data) ? response.data : {});
        }
      });
    });
  }

  /**
   * Set a local storage item via content script
   */
  static async setLocalStorageItem(tabId, key, value) {
    return new Promise((resolve, reject) => {
      chrome.tabs.sendMessage(tabId, { action: "setLocalStorage", key: key, value: value }, (response) => {
        if (chrome.runtime.lastError) {
          this.injectContentScript(tabId).then(() => {
            chrome.tabs.sendMessage(tabId, { action: "setLocalStorage", key: key, value: value }, (retryResponse) => {
              if (retryResponse && retryResponse.success) resolve();
              else reject(new Error(retryResponse?.error || "Failed to set Local Storage item"));
            });
          });
        } else if (response && response.success) {
          resolve();
        } else {
          reject(new Error(response?.error || "Failed to set Local Storage item"));
        }
      });
    });
  }

  /**
   * Delete a local storage item via content script
   */
  static async deleteLocalStorageItem(tabId, key) {
    return new Promise((resolve, reject) => {
      chrome.tabs.sendMessage(tabId, { action: "removeLocalStorage", key: key }, (response) => {
        if (chrome.runtime.lastError) {
          this.injectContentScript(tabId).then(() => {
            chrome.tabs.sendMessage(tabId, { action: "removeLocalStorage", key: key }, (retryResponse) => {
              if (retryResponse && retryResponse.success) resolve();
              else reject(new Error(retryResponse?.error || "Failed to remove Local Storage item"));
            });
          });
        } else if (response && response.success) {
          resolve();
        } else {
          reject(new Error(response?.error || "Failed to remove Local Storage item"));
        }
      });
    });
  }

  /**
   * Inject content script if it's not present (needed for some tabs)
   */
  static async injectContentScript(tabId) {
    return new Promise((resolve) => {
      chrome.scripting.executeScript({
        target: { tabId: tabId },
        files: ['content.js']
      }, () => resolve());
    });
  }
}
