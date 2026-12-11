// TokenStack - Import/Export Service
import { StorageService } from './storageService.js';

function normalizeSite(raw) {
  let s = (raw || '').trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  try { return new URL(s).origin; } catch { return s; }
}

export class ImportExportService {
  
  static generateExportJSON(url, cookies, localStorageData, sessionStorageData = {}, type = 'both') {
    const domain = new URL(url).hostname;
    const exportData = {
      version: 1,
      website: domain,
      exportedAt: new Date().toISOString()
    };

    if (type === 'cookies' || type === 'both') {
      exportData.cookies = cookies;
    }
    
    if (type === 'localStorage' || type === 'both') {
      exportData.localStorage = localStorageData;
    }
    
    if (type === 'sessionStorage' || type === 'both') {
      exportData.sessionStorage = sessionStorageData;
    }

    return JSON.stringify(exportData, null, 2);
  }

  static downloadJSON(jsonString, filename) {
    const blob = new Blob([jsonString], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  static async processImport(jsonString, url, tabId, type = 'both') {
    try {
      const data = JSON.parse(jsonString);
      
      // Basic validation
      if (!data.version || (!data.cookies && !data.localStorage && !data.sessionStorage)) {
        throw new Error("Invalid TokenStack JSON file format.");
      }

      let results = {
        cookiesImported: 0,
        localStorageImported: 0,
        sessionStorageImported: 0
      };

      if ((type === 'cookies' || type === 'both') && data.cookies && Array.isArray(data.cookies)) {
        for (const cookie of data.cookies) {
          if (!cookie || !cookie.name) continue;

          // Build the URL from the cookie's own domain + path. This is what
          // lets cookies on sibling hosts (e.g. api.example.com) be restored.
          const cookieUrl = StorageService.getCookieUrl(cookie) || url;

          let cookieData = {
            url: cookieUrl,
            name: cookie.name,
            value: cookie.value,
            path: cookie.path || '/',
            secure: Boolean(cookie.secure),
            httpOnly: Boolean(cookie.httpOnly)
          };

          // Preserve host-only cookies instead of widening them to a
          // domain cookie. Older exports had no hostOnly field, so retain
          // the previous behaviour (set the domain) for those.
          if (cookie.domain && cookie.hostOnly !== true) {
            cookieData.domain = cookie.domain;
          }
          if (cookie.sameSite) {
            cookieData.sameSite = cookie.sameSite;
          }
          if (cookie.partitionKey && cookie.partitionKey.topLevelSite) {
            cookieData.partitionKey = {
              topLevelSite: normalizeSite(cookie.partitionKey.topLevelSite),
              hasCrossSiteAncestor: Boolean(cookie.partitionKey.hasCrossSiteAncestor)
            };
          }
          if (cookie.expirationDate) {
            cookieData.expirationDate = cookie.expirationDate;
          }
          if (cookie.storeId) {
            cookieData.storeId = cookie.storeId;
          }
          await StorageService.setCookie(cookieData);
          results.cookiesImported++;
        }
      }

      if ((type === 'localStorage' || type === 'both') && data.localStorage && typeof data.localStorage === 'object') {
        for (const [key, value] of Object.entries(data.localStorage)) {
          await StorageService.setLocalStorageItem(tabId, key, value);
          results.localStorageImported++;
        }
      }



      if ((type === 'sessionStorage' || type === 'both') && data.sessionStorage && typeof data.sessionStorage === 'object') {
        for (const [key, value] of Object.entries(data.sessionStorage)) {
          await StorageService.setSessionStorageItem(tabId, key, value);
          results.sessionStorageImported++;
        }
      }

      return { success: true, results };
    } catch (e) {
      return { success: false, error: e.message };
    }
  }
}
