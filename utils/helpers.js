// TokenStack - Utilities

const byteLen = (s) => new Blob([s ?? '']).size;

export const Utils = {
  formatDate: (timestamp) => {
    if (!timestamp) return 'Session';
    const date = new Date(timestamp * 1000);
    return date.toLocaleString();
  },

  truncate: (str, length = 50) => {
    if (!str) return '';
    return str.length > length ? str.substring(0, length) + '...' : str;
  },

  getDomainFromUrl: (url) => {
    try {
      const parsedUrl = new URL(url);
      return parsedUrl.hostname;
    } catch (e) {
      return url;
    }
  },

  estimateSize: (str) => {
    if (!str) return '0 B';
    const bytes = new Blob([str]).size;
    if (bytes < 1024) return bytes + ' B';
    else if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
    else return (bytes / 1048576).toFixed(1) + ' MB';
  },

  // Byte length of a string (UTF-8), matching how DevTools reports cookie Size.
  byteLength: (str) => byteLen(str),

  // DevTools-style cookie size: name + value + domain + path (bytes).
  cookieSize: (c) => {
    if (!c) return 0;
    return byteLen(c.name) + byteLen(c.value) + byteLen(c.domain) + byteLen(c.path);
  },

  // Local Storage entry size: name + value (bytes).
  storageSize: (name, value) => byteLen(name) + byteLen(value),

  // Full expiry label: "Session" or a locale date-time.
  formatExpiry: (c) => {
    if (!c || c.session || !c.expirationDate) return 'Session';
    return new Date(c.expirationDate * 1000).toLocaleString();
  },

  // Short expiry for meta lines: "Session" or YYYY-MM-DD.
  expiryShort: (c) => {
    if (!c || c.session || !c.expirationDate) return 'Session';
    return new Date(c.expirationDate * 1000).toISOString().slice(0, 10);
  },

  // Chrome reports no_restriction / unspecified; DevTools shows None / blank.
  sameSiteLabel: (c) => {
    switch (c?.sameSite) {
      case 'no_restriction': return 'None';
      case 'lax': return 'Lax';
      case 'strict': return 'Strict';
      default: return '—';
    }
  },

  partitionLabel: (c) => c?.partitionKey?.topLevelSite || '—',

  showToast: (message, type = 'success') => {
    const existingToast = document.querySelector('.toast');
    if (existingToast) existingToast.remove();

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerText = message;
    
    document.body.appendChild(toast);
    
    setTimeout(() => {
      toast.classList.add('show');
    }, 10);

    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => {
        toast.remove();
      }, 300);
    }, 3000);
  }
};
