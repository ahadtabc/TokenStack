// TokenStack - Storage Service
import { getRegistrableDomain, isQueryableDomain, isSameSite } from '../utils/domainUtils.js';

export class StorageService {
  /**
   * Get every cookie that belongs to the site of a tab.
   *
   * A plain `{ url }` lookup only returns cookies that would be sent to the
   * exact origin. Auth cookies are often scoped to a parent domain
   * (e.g. .example.com) or a sibling API host (api.example.com), so we also
   * query the page host, every parent domain revealed by the page's own
   * cookies, and same-site origins seen in resource timing.
   */
  static async getCookies(url, tabId = null) {
    let parsed;
    try {
      parsed = new URL(url);
    } catch (e) {
      return [];
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return [];
    }

    const hostname = parsed.hostname.toLowerCase();
    const pageCookies = await this.getAllCookies({ url });
    const domainCandidates = new Set();

    // A cookie scoped to .example.com reveals the site boundary directly.
    for (const cookie of pageCookies) {
      if (cookie.domain && cookie.domain.startsWith('.')) {
        const domain = cookie.domain.replace(/^\./, '').toLowerCase();
        if (isQueryableDomain(domain)) domainCandidates.add(domain);
      }
    }

    // The page host itself (catches subdomains and every cookie path).
    if (isQueryableDomain(hostname)) domainCandidates.add(hostname);

    // Same-site API/asset hosts that the page actually communicated with.
    for (const origin of await this.getResourceOrigins(tabId)) {
      try {
        const originHost = new URL(origin).hostname.toLowerCase();
        if (isSameSite(hostname, originHost) && isQueryableDomain(originHost)) {
          domainCandidates.add(originHost);
        }
      } catch (e) {
        // Ignore malformed resource URLs.
      }
    }

    // The registrable domain (covers sibling hosts that were not observable
    // in resource timing, such as cookies set through a redirect).
    const registrableDomain = getRegistrableDomain(hostname);
    if (isQueryableDomain(registrableDomain)) domainCandidates.add(registrableDomain);

    const merged = [...pageCookies];
    for (const domain of domainCandidates) {
      const domainCookies = await this.getAllCookies({ domain });
      merged.push(...domainCookies);
    }

    return this.dedupeCookies(merged);
  }

  /**
   * Promisified chrome.cookies.getAll wrapper.
   */
  static async getAllCookies(filter) {
    return new Promise((resolve) => {
      chrome.cookies.getAll(filter, (cookies) => {
        resolve(cookies || []);
      });
    });
  }

  /**
   * Remove duplicate cookie records returned by overlapping queries.
   */
  static dedupeCookies(cookies) {
    const seen = new Set();
    const unique = [];

    for (const cookie of cookies) {
      const partition = cookie.partitionKey
        ? `${cookie.partitionKey.topLevelSite || ''}|${cookie.partitionKey.hasCrossSiteAncestor || false}`
        : '';
      const key = [
        cookie.storeId || '0',
        cookie.name,
        cookie.domain,
        cookie.path,
        cookie.hostOnly ? 'host' : 'domain',
        partition
      ].join('|');

      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(cookie);
    }

    return unique.sort((a, b) =>
      a.name.localeCompare(b.name) ||
      (a.domain || '').localeCompare(b.domain || '') ||
      (a.path || '').localeCompare(b.path || '')
    );
  }

  /**
   * Ask the content script for origins the page has contacted. This exposes
   * sibling API hosts that a URL-based cookie query would miss.
   */
  static async getResourceOrigins(tabId) {
    if (!tabId) return [];

    const request = () => new Promise((resolve) => {
      chrome.tabs.sendMessage(tabId, { action: 'getResourceOrigins' }, (response) => {
        if (chrome.runtime.lastError) {
          resolve(null);
          return;
        }
        resolve(response);
      });
    });

    let response = await request();
    if (!response) {
      await this.injectContentScript(tabId);
      response = await request();
    }

    return response && Array.isArray(response.origins) ? response.origins : [];
  }

  /**
   * Build a URL that identifies a specific cookie (needed for deleting or
   * editing cookies that live on a sibling subdomain).
   */
  static getCookieUrl(cookie) {
    const domain = (cookie && cookie.domain ? cookie.domain : '').replace(/^\./, '');
    if (!domain) return null;
    const scheme = cookie && cookie.secure ? 'https' : 'http';
    let path = (cookie && cookie.path) || '/';
    if (!path.startsWith('/')) path = '/' + path;
    return `${scheme}://${domain}${path}`;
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
   * Get all session storage data from the active tab using content script
   */
  static async getSessionStorage(tabId) {
    return new Promise((resolve) => {
      chrome.tabs.sendMessage(tabId, { action: "getSessionStorage" }, (response) => {
        if (chrome.runtime.lastError) {
          this.injectContentScript(tabId).then(() => {
            chrome.tabs.sendMessage(tabId, { action: "getSessionStorage" }, (retryResponse) => {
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
   * Set a session storage item via content script
   */
  static async setSessionStorageItem(tabId, key, value) {
    return new Promise((resolve, reject) => {
      chrome.tabs.sendMessage(tabId, { action: "setSessionStorage", key: key, value: value }, (response) => {
        if (chrome.runtime.lastError) {
          this.injectContentScript(tabId).then(() => {
            chrome.tabs.sendMessage(tabId, { action: "setSessionStorage", key: key, value: value }, (retryResponse) => {
              if (retryResponse && retryResponse.success) resolve();
              else reject(new Error(retryResponse?.error || "Failed to set Session Storage item"));
            });
          });
        } else if (response && response.success) {
          resolve();
        } else {
          reject(new Error(response?.error || "Failed to set Session Storage item"));
        }
      });
    });
  }

  /**
   * Delete a session storage item via content script
   */
  static async deleteSessionStorageItem(tabId, key) {
    return new Promise((resolve, reject) => {
      chrome.tabs.sendMessage(tabId, { action: "removeSessionStorage", key: key }, (response) => {
        if (chrome.runtime.lastError) {
          this.injectContentScript(tabId).then(() => {
            chrome.tabs.sendMessage(tabId, { action: "removeSessionStorage", key: key }, (retryResponse) => {
              if (retryResponse && retryResponse.success) resolve();
              else reject(new Error(retryResponse?.error || "Failed to remove Session Storage item"));
            });
          });
        } else if (response && response.success) {
          resolve();
        } else {
          reject(new Error(response?.error || "Failed to remove Session Storage item"));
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
