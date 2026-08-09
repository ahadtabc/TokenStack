import { StorageService } from './services/storageService.js';
import { ImportExportService } from './services/importExportService.js';
import { Utils } from './utils/helpers.js';

// ─── State ────────────────────────────────────────────────────────────────
let currentTab   = null;
let cookiesData  = [];
let lsData       = {};
let currentView  = 'both';
let searchQuery  = '';
let settings = { confirmBeforeDelete: true, autoRefresh: true, theme: 'dark' };
let _confirmResolve = null;


// ─── DOM refs ─────────────────────────────────────────────────────────────
const $  = id => document.getElementById(id);
const $$ = sel => document.querySelector(sel);

// ─── Security ─────────────────────────────────────────────────────────────
document.addEventListener('contextmenu', event => event.preventDefault());
document.addEventListener('keydown', event => {
  if (
    event.key === 'F12' || 
    (event.ctrlKey && event.shiftKey && (event.key === 'I' || event.key === 'J' || event.key === 'C')) || 
    (event.ctrlKey && event.key === 'U')
  ) {
    event.preventDefault();
  }
});

// ─── Init ─────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  // Load settings & apply theme
  chrome.storage.local.get(
    { theme: 'auto', confirmBeforeDelete: true, autoRefresh: true },
    items => {
      settings = items;
      applyTheme(items.theme);

      // Sync settings sheet UI
      $('setting-confirm').checked = items.confirmBeforeDelete;
      $('setting-refresh').checked = items.autoRefresh;

      const pick = document.querySelector(`input[name="theme-pick"][value="${items.theme}"]`);
      if (pick) pick.checked = true;
    }
  );

  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (settings.theme === 'auto') {
      applyTheme('auto');
    }
  });

  // Get active tab
  chrome.runtime.sendMessage({ action: 'getActiveTab' }, async response => {
    if (response?.tab) {
      currentTab = response.tab;
      $('site-info').textContent = Utils.getDomainFromUrl(currentTab.url);
      await loadData();
      bindEvents();
    }
  });
});



function applyTheme(theme) {
  settings.theme = theme;
  let activeTheme = theme;
  if (theme === 'auto') {
    activeTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.body.className = `theme-${activeTheme}`;
}

// ─── Data ─────────────────────────────────────────────────────────────────
async function loadData() {
  if (!currentTab) return;
  cookiesData = await StorageService.getCookies(currentTab.url);
  lsData      = await StorageService.getLocalStorage(currentTab.id);
  $('count-cookies').textContent = cookiesData.length;
  $('count-ls').textContent      = Object.keys(lsData).length;
  render();
}

function render() {
  const list = $('data-list');
  list.innerHTML = '';

  let items = [];
  if (currentView === 'cookies' || currentView === 'both') {
    items.push(...cookiesData.map(c => ({ ...c, _type: 'cookie' })));
  }
  if (currentView === 'localStorage' || currentView === 'both') {
    items.push(...Object.keys(lsData).map(k => ({ name: k, value: lsData[k], _type: 'localStorage' })));
  }

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    items = items.filter(i =>
      i.name.toLowerCase().includes(q) || (i.value || '').toLowerCase().includes(q)
    );
  }

  if (!items.length) {
    list.innerHTML = `
      <div class="empty-state">
        <svg width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="8" y="10" width="24" height="20" rx="3"/><path d="M14 17h12M14 22h8"/>
        </svg>
        <p>${searchQuery ? 'No results match your search.' : 'No data found for this site.'}</p>
      </div>`;
    return;
  }

  items.forEach((item, idx) => {
    const isCk   = item._type === 'cookie';
    const isLs   = item._type === 'localStorage';
    let badge = '';
    if (isCk) badge = '<span class="row-badge ck">CK</span>';
    else badge = '<span class="row-badge ls">LS</span>';
    const valStr = (item.value || '');
    const preview = Utils.truncate(valStr, 80);

    const row = document.createElement('div');
    row.className = 'data-row';
    row.style.animationDelay = `${idx * 22}ms`;

    row.innerHTML = `
      <div class="row-left">
        <div class="row-meta">
          ${badge}
          <span class="row-key">${escHtml(item.name)}</span>
        </div>
        <div class="row-val" title="Click to expand">${escHtml(preview)}</div>
      </div>
      <div class="row-actions">
        <button class="row-act" title="Copy value">
          <svg width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="7" height="7" rx="1.5"/><path d="M2 9V2h7"/></svg>
        </button>
        <button class="row-act" title="Edit">
          <svg width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2l2 2-7 7H2V9l7-7z"/></svg>
        </button>
        <button class="row-act danger" title="Delete">
          <svg width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3.5h9M4.5 3.5v-1a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v1M5.5 6v3.5M7.5 6v3.5M3 3.5l.7 7a1 1 0 0 0 1 .9h2.6a1 1 0 0 0 1-.9l.7-7"/></svg>
        </button>
      </div>`;

    const valEl  = row.querySelector('.row-val');
    const [btnCopy, btnEdit, btnDel] = row.querySelectorAll('.row-act');

    // Expand value on click
    valEl.addEventListener('click', () => {
      const expanded = valEl.classList.toggle('expanded');
      valEl.textContent = expanded ? valStr : preview;
    });

    // Copy
    btnCopy.addEventListener('click', e => {
      e.stopPropagation();
      navigator.clipboard.writeText(valStr);
      toast('Copied to clipboard', 'success');
    });

    // Edit
    btnEdit.addEventListener('click', e => {
      e.stopPropagation();
      openEditor(item, item._type);
    });

    // Delete
    btnDel.addEventListener('click', async e => {
      e.stopPropagation();
      const ok = await customConfirm(
        `Delete "${item.name}"?`,
        'This will permanently remove this item from the site.'
      );
      if (!ok) return;
      try {
        if (item._type === 'cookie') await StorageService.deleteCookie(currentTab.url, item.name);
        else if (item._type === 'localStorage') await StorageService.deleteLocalStorageItem(currentTab.id, item.name);
        toast('Deleted', 'success');
        await loadData();
      } catch (err) { toast('Delete failed', 'error'); }
    });

    list.appendChild(row);
  });
}

// ─── Events ───────────────────────────────────────────────────────────────
function bindEvents() {
  // Tabs
  document.querySelectorAll('input[name="storage-tab"]').forEach(r =>
    r.addEventListener('change', e => { currentView = e.target.value; render(); })
  );

  // Search
  $('search-input').addEventListener('input', e => { searchQuery = e.target.value; render(); });

  // Toolbar
  $('btn-refresh').addEventListener('click', async () => { 
    toast('Refreshing data...', 'success');
    await loadData();
  });
  $('btn-add').addEventListener('click', () =>
    openEditor(null, currentView === 'localStorage' ? 'localStorage' : 'cookie')
  );

  // Delete All
  $('btn-delete-all').addEventListener('click', async () => {
    const isCookieView = currentView === 'cookies';
    const isLsView     = currentView === 'localStorage';
    const isBoth       = currentView === 'both';

    const cookieCount  = cookiesData.length;
    const lsCount      = Object.keys(lsData).length;

    let what = '';
    let count = 0;
    if (isCookieView)  { what = `${cookieCount} cookie${cookieCount !== 1 ? 's' : ''}`;      count = cookieCount; }
    else if (isLsView) { what = `${lsCount} local storage item${lsCount !== 1 ? 's' : ''}`;  count = lsCount; }
    else { 
      count = cookieCount + lsCount;
      let parts = [];
      if (cookieCount) parts.push(`${cookieCount} cookie${cookieCount !== 1 ? 's' : ''}`);
      if (lsCount) parts.push(`${lsCount} local storage item${lsCount !== 1 ? 's' : ''}`);
      what = parts.join(', ');
    }

    if (count === 0) { toast('Nothing to delete', ''); return; }

    const ok = await customConfirm(
      'Delete All',
      `Permanently delete ${what} for this site?\nThis action cannot be undone.`
    );
    if (!ok) return;

    try {
      const tasks = [];
      if (isCookieView || isBoth) {
        for (const c of cookiesData) tasks.push(StorageService.deleteCookie(currentTab.url, c.name));
      }
      if (isLsView || isBoth) {
        for (const k of Object.keys(lsData)) tasks.push(StorageService.deleteLocalStorageItem(currentTab.id, k));
      }
      await Promise.all(tasks);
      toast(`Deleted ${count} item${count !== 1 ? 's' : ''}`, 'success');
      await loadData();
    } catch (err) {
      toast('Delete failed: ' + err.message, 'error');
    }
  });

  // Export
  $('btn-export').addEventListener('click', () => {
    const json = ImportExportService.generateExportJSON(currentTab.url, cookiesData, lsData, currentView);
    $('json-editor-content').value = json;
    $('json-modal-title').textContent = 'Export JSON';
    $('btn-json-download').style.display = '';
    $('btn-json-import').style.display   = 'none';
    
    // Set unified action button to Copy
    $('json-action-text').textContent = 'Copy';
    $('json-icon-copy').style.display = '';
    $('json-icon-upload').style.display = 'none';
    $('btn-json-action').dataset.mode = 'copy';
    
    $('json-editor-content').readOnly    = true;
    showOverlay('json-modal');
  });

  // Import
  $('btn-import').addEventListener('click', () => {
    $('json-editor-content').value    = '';
    $('json-modal-title').textContent = 'Import JSON';
    $('btn-json-download').style.display = 'none';
    $('btn-json-import').style.display   = '';
    
    // Set unified action button to Upload
    $('json-action-text').textContent = 'Upload';
    $('json-icon-copy').style.display = 'none';
    $('json-icon-upload').style.display = '';
    $('btn-json-action').dataset.mode = 'upload';
    
    $('json-editor-content').readOnly    = false;
    showOverlay('json-modal');
  });

  // Settings
  $('btn-open-settings').addEventListener('click', () => {
    showOverlay('settings-modal');
    $('settings-icon-closed').style.display = 'none';
    $('settings-icon-open').style.display   = 'block';
    $('btn-open-settings').style.color = 'var(--c-accent)';
  });

  const closeSettings = () => {
    hideOverlay('settings-modal');
    $('settings-icon-closed').style.display = 'block';
    $('settings-icon-open').style.display   = 'none';
    $('btn-open-settings').style.color = '';
  };
  $('btn-close-settings').addEventListener('click', closeSettings);

  $('setting-confirm').addEventListener('change', saveSettings);
  $('setting-refresh').addEventListener('change', saveSettings);
  document.querySelectorAll('input[name="theme-pick"]').forEach(r =>
    r.addEventListener('change', e => { applyTheme(e.target.value); saveSettings(); })
  );

  // Editor modal
  $('btn-close-modal').addEventListener('click', () => hideOverlay('editor-modal'));
  $('btn-cancel-edit').addEventListener('click', () => hideOverlay('editor-modal'));
  $('editor-form').addEventListener('submit', handleSave);
  $('btn-save-edit').addEventListener('click', () => $('editor-form').requestSubmit());

  // JSON modal
  $('btn-close-json-modal').addEventListener('click', () => hideOverlay('json-modal'));
  
  $('btn-json-action').addEventListener('click', async () => {
    const mode = $('btn-json-action').dataset.mode;
    if (mode === 'copy') {
      navigator.clipboard.writeText($('json-editor-content').value);
      toast('Copied', 'success');
    } else if (mode === 'upload') {
      $('json-file-upload').click();
    }
  });

  $('json-file-upload').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      $('json-editor-content').value = ev.target.result;
      toast('File loaded', 'success');
    };
    reader.onerror = () => toast('Error reading file', 'error');
    reader.readAsText(file);
    e.target.value = '';
  });

  $('btn-json-download').addEventListener('click', () => {
    const domain = Utils.getDomainFromUrl(currentTab.url);
    ImportExportService.downloadJSON($('json-editor-content').value, `${domain}-dataheist.json`);
    toast('Downloaded', 'success');
  });
  $('btn-json-import').addEventListener('click', async () => {
    const json = $('json-editor-content').value;
    if (!json.trim()) return;
    const res = await ImportExportService.processImport(json, currentTab.url, currentTab.id, currentView);
    if (res.success) {
      const cCount = res.results.cookiesImported;
      const lsCount = res.results.localStorageImported;
      let msgParts = [];
      if (cCount > 0) msgParts.push(`${cCount} cookie${cCount !== 1 ? 's' : ''}`);
      if (lsCount > 0) msgParts.push(`${lsCount} local storage item${lsCount !== 1 ? 's' : ''}`);
      
      const msg = msgParts.length > 0 ? `Imported ${msgParts.join(' and ')}` : 'Nothing was imported';
      toast(msg, 'success');
      hideOverlay('json-modal');
      await loadData();
    } else {
      toast(`Import failed: ${res.error}`, 'error');
    }
  });

  // Close overlays on backdrop click
  document.querySelectorAll('.overlay').forEach(o =>
    o.addEventListener('click', e => {
      if (e.target === o) {
        if (o.id === 'settings-modal') closeSettings();
        else hideOverlay(o.id);
      }
    })
  );
}

// ─── Settings ─────────────────────────────────────────────────────────────
function saveSettings() {
  settings.confirmBeforeDelete = $('setting-confirm').checked;
  settings.autoRefresh         = $('setting-refresh').checked;
  chrome.storage.local.set(settings);
}

// Wire up setting toggles to save immediately
$('setting-confirm').addEventListener('change', saveSettings);
$('setting-refresh').addEventListener('change', saveSettings);

// ─── Overlay helpers ──────────────────────────────────────────────────────
function showOverlay(id) { $(id).classList.remove('hidden'); }
function hideOverlay(id) { $(id).classList.add('hidden'); }

// ─── Editor ───────────────────────────────────────────────────────────────
function openEditor(item, type) {
  $('modal-title').textContent = item ? 'Edit Entry' : 'New Entry';
  $('edit-type').value          = type;
  $('edit-original-name').value = item ? item.name : '';
  $('edit-name').value          = item ? item.name : '';
  $('edit-value').value         = item ? (item.value || '') : '';

  const cFields = $('cookie-fields');
  if (type === 'cookie') {
    cFields.style.display = 'block';
    const dom = Utils.getDomainFromUrl(currentTab.url);
    $('edit-domain').value      = item?.domain || `.${dom}`;
    $('edit-path').value        = item?.path   || '/';
    $('edit-expiration').value  = item?.expirationDate ? Math.floor(item.expirationDate) : '';
    $('edit-secure').checked    = item?.secure   || false;
    $('edit-httponly').checked  = item?.httpOnly || false;
    $('edit-samesite').value    = item?.sameSite || 'unspecified';
  } else {
    cFields.style.display = 'none';
  }

  showOverlay('editor-modal');
}

async function handleSave(e) {
  e.preventDefault();
  const type    = $('edit-type').value;
  const oldName = $('edit-original-name').value;
  const name    = $('edit-name').value;
  const value   = $('edit-value').value;

  try {
    if (type === 'cookie') {
      if (oldName && oldName !== name) await StorageService.deleteCookie(currentTab.url, oldName);
      const exp = $('edit-expiration').value;
      await StorageService.setCookie({
        url:    currentTab.url,
        name, value,
        domain: $('edit-domain').value   || undefined,
        path:   $('edit-path').value     || '/',
        secure: $('edit-secure').checked,
        httpOnly: $('edit-httponly').checked,
        sameSite: $('edit-samesite').value === 'unspecified' ? undefined : $('edit-samesite').value,
        ...(exp ? { expirationDate: parseFloat(exp) } : {})
      });
    } else if (type === 'localStorage') {
      if (oldName && oldName !== name) await StorageService.deleteLocalStorageItem(currentTab.id, oldName);
      await StorageService.setLocalStorageItem(currentTab.id, name, value);
    }
    toast('Saved', 'success');
    hideOverlay('editor-modal');
    await loadData();
  } catch (err) { toast('Save failed: ' + err.message, 'error'); }
}

// ─── Custom Confirm Modal ────────────────────────────────────────────────
function customConfirm(title, desc) {
  return new Promise(resolve => {
    _confirmResolve = resolve;
    $('confirm-title').textContent = title;
    $('confirm-desc').textContent  = desc;
    showOverlay('confirm-modal');
  });
}

// wire confirm buttons once
document.getElementById('confirm-ok').addEventListener('click', () => {
  hideOverlay('confirm-modal');
  if (_confirmResolve) { _confirmResolve(true); _confirmResolve = null; }
});
document.getElementById('confirm-cancel').addEventListener('click', () => {
  hideOverlay('confirm-modal');
  if (_confirmResolve) { _confirmResolve(false); _confirmResolve = null; }
});
document.getElementById('confirm-modal').addEventListener('click', e => {
  if (e.target === document.getElementById('confirm-modal')) {
    hideOverlay('confirm-modal');
    if (_confirmResolve) { _confirmResolve(false); _confirmResolve = null; }
  }
});

// ─── Toast ────────────────────────────────────────────────────────────────
let _toastTimer;
function toast(msg, type = '') {
  const el = $('toast');
  let icon = '';
  if (type === 'success') {
    icon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--c-accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><path d="M20 6L9 17l-5-5"/></svg>`;
  } else if (type === 'error') {
    icon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--c-red)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;
  } else if (type === 'warning') {
    icon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
  } else {
    icon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0; opacity: 0.7"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`;
  }
  el.innerHTML = `<div class="toast-content">${icon}<span>${msg}</span></div>`;
  el.className   = `toast show ${type}`;
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => el.classList.remove('show'), 3000);
}

// ─── Util ─────────────────────────────────────────────────────────────────
function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
