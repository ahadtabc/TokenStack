// DataHeist - Import/Export Service
import { StorageService } from './storageService.js';

export class ImportExportService {
  
  static generateExportJSON(url, cookies, localStorageData, type = 'both') {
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
      if (!data.version || (!data.cookies && !data.localStorage)) {
        throw new Error("Invalid DataHeist JSON file format.");
      }

      let results = {
        cookiesImported: 0,
        localStorageImported: 0
      };

      if ((type === 'cookies' || type === 'both') && data.cookies && Array.isArray(data.cookies)) {
        const parsedUrl = new URL(url);
        const protocol = parsedUrl.protocol;
        
        for (const cookie of data.cookies) {
          // Construct proper URL for the cookie based on domain
          let cookieUrl = (cookie.secure ? "https://" : "http://") + cookie.domain.replace(/^\./, "");
          // Fallback if domain is weird
          if(!cookie.domain) cookieUrl = url;
          
          let cookieData = {
            url: cookieUrl,
            name: cookie.name,
            value: cookie.value,
            domain: cookie.domain,
            path: cookie.path,
            secure: cookie.secure,
            httpOnly: cookie.httpOnly,
            sameSite: cookie.sameSite
          };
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



      return { success: true, results };
    } catch (e) {
      return { success: false, error: e.message };
    }
  }
}
