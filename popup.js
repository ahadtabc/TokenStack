import { StorageService } from './services/storageService.js';
import { ImportExportService } from './services/importExportService.js';
import { Utils } from './utils/helpers.js';

// ─── State ────────────────────────────────────────────────────────────────
let currentTab   = null;
let cookiesData  = [];
let lsData       = {};
let ssData       = {};
let currentView  = 'both';
let searchQuery  = '';
let settings = { confirmBeforeDelete: true, autoRefresh: true, theme: 'dark' };
let _confirmResolve = null;
let editingItem  = null;


// ─── DOM refs ─────────────────────────────────────────────────────────────
const $  = id => document.getElementById(id);
const $$ = sel => document.querySelector(sel);

// ─── Security + field context menu ────────────────────────────────────────
// Right-click is blocked everywhere except text fields, where a small
// Cut / Copy / Paste / Select All / Copy All menu is shown instead.
let ctxField = null;

function hideCtxMenu() {
  const m = $('ctx-menu');
  if (m) m.hidden = true;
  ctxField = null;
}

function showCtxMenu(field, x, y) {
  const menu = $('ctx-menu');
  if (!menu) return;
  ctxField = field;
  const readonly = field.readOnly || field.disabled;
  const hasSel = typeof field.selectionStart === 'number' && field.selectionEnd > field.selectionStart;
  menu.querySelector('[data-ctx="cut"]').classList.toggle('disabled', readonly || !hasSel);
  menu.querySelector('[data-ctx="copy"]').classList.toggle('disabled', !hasSel);
  menu.querySelector('[data-ctx="paste"]').classList.toggle('disabled', readonly);
  menu.hidden = false;
  const r = menu.getBoundingClientRect();
  menu.style.left = Math.max(4, Math.min(x, window.innerWidth - r.width - 6)) + 'px';
  menu.style.top = Math.max(4, Math.min(y, window.innerHeight - r.height - 6)) + 'px';
  field.focus();
}

function isTextField(el) {
  if (!el) return false;
  if (el.tagName === 'TEXTAREA') return true;
  if (el.tagName !== 'INPUT') return false;
  return ['', 'text', 'search', 'url', 'email', 'password', 'number', 'tel'].includes((el.type || '').toLowerCase());
}

document.addEventListener('contextmenu', event => {
  const field = event.target.closest?.('input, textarea');
  if (isTextField(field) && !field.disabled) {
    event.preventDefault();
    showCtxMenu(field, event.clientX, event.clientY);
  } else {
    event.preventDefault();
  }
});

document.addEventListener('click', event => {
  if (!$('ctx-menu')?.contains(event.target)) hideCtxMenu();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') hideCtxMenu();
});

$('ctx-menu')?.addEventListener('click', async event => {
  const btn = event.target.closest('[data-ctx]');
  if (!btn || btn.classList.contains('disabled')) return;
  const f = ctxField;
  const action = btn.dataset.ctx;
  hideCtxMenu();
  if (!f) return;
  f.focus();
  try {
    if (action === 'select-all') {
      f.select?.();
    } else if (action === 'copy-all') {
      await navigator.clipboard.writeText(f.value || '');
      toast('Copied all', 'success');
    } else if (action === 'copy') {
      await navigator.clipboard.writeText(f.value.slice(f.selectionStart, f.selectionEnd));
      toast('Copied', 'success');
    } else if (action === 'cut') {
      await navigator.clipboard.writeText(f.value.slice(f.selectionStart, f.selectionEnd));
      f.setRangeText('', f.selectionStart, f.selectionEnd, 'end');
      f.dispatchEvent(new Event('input', { bubbles: true }));
      toast('Cut', 'success');
    } else if (action === 'paste') {
      const t = await navigator.clipboard.readText();
      if (t) {
        f.setRangeText(t, f.selectionStart, f.selectionEnd, 'end');
        f.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
  } catch {
    toast(action === 'paste' ? 'Paste blocked — use Ctrl+V' : 'Copy failed', 'error');
  }
});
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
  // Footer version always comes from the manifest (single source of truth)
  const vn = $('version-num');
  const manifestVersion = chrome.runtime.getManifest?.()?.version;
  if (vn && manifestVersion) vn.textContent = 'v' + manifestVersion;
  const sv = $('settings-version');
  if (sv && manifestVersion) sv.textContent = `TokenStack v${manifestVersion}`;

  // Load settings & apply theme
  chrome.storage.local.get(
    { theme: 'auto', confirmBeforeDelete: true, autoRefresh: true },
    items => {
      settings = items;
      applyTheme(items.theme);

      // Sync settings sheet UI
      $('setting-confirm').checked = items.confirmBeforeDelete;
      const refreshToggle = $('setting-refresh');
      if (refreshToggle) refreshToggle.checked = items.autoRefresh;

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
      if (globalThis.TokenStackReview) {
        TokenStackReview.maybeShow(document.getElementById('review-slot'));
      }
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
  cookiesData = await StorageService.getCookies(currentTab.url, currentTab.id);
  lsData      = await StorageService.getLocalStorage(currentTab.id);
  ssData      = await StorageService.getSessionStorage(currentTab.id);
  $('count-cookies').textContent = cookiesData.length;
  $('count-ls').textContent      = Object.keys(lsData).length;
  $('count-ss').textContent      = Object.keys(ssData).length;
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
  if (currentView === 'sessionStorage' || currentView === 'both') {
    items.push(...Object.keys(ssData).map(k => ({ name: k, value: ssData[k], _type: 'sessionStorage' })));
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
        <span class="material-symbols-rounded" aria-hidden="true">inbox</span>
        <p>${searchQuery ? 'No results match your search.' : 'No data found for this site.'}</p>
      </div>`;
    return;
  }

  items.forEach((item, idx) => {
    const isCk   = item._type === 'cookie';
    const isLs   = item._type === 'localStorage';
    const isSs   = item._type === 'sessionStorage';
    let badge = '';
    if (isCk) badge = '<span class="row-badge ck">CK</span>';
    else if (isSs) badge = '<span class="row-badge ss">SS</span>';
    else badge = '<span class="row-badge ls">LS</span>';
    const valStr = (item.value || '');
    const preview = Utils.truncate(valStr, 80);
    const domainHint = isCk && item.domain
      ? `<span class="row-domain" title="Cookie domain">${escHtml(item.domain)}</span>`
      : '';

    // DevTools-style fields: size, expiry, SameSite, partition (all fetched via chrome.cookies)
    const sizeB = isCk ? Utils.cookieSize(item) : Utils.storageSize(item.name, item.value);
    const expiryLabel = isCk ? Utils.formatExpiry(item) : '—';
    const expiryShort = isCk ? Utils.expiryShort(item) : '';
    const sameSiteLabel = isCk ? Utils.sameSiteLabel(item) : '—';
    const partitionLabel = isCk ? Utils.partitionLabel(item) : '—';
    const crossLabel = isCk && item.partitionKey
      ? (item.partitionKey.hasCrossSiteAncestor ? 'Yes' : 'No')
      : '—';
    const metaParts = isCk
      ? [item.path || '/', expiryShort, `${sizeB} B`,
         item.secure ? 'Secure' : '', item.httpOnly ? 'HttpOnly' : '',
         sameSiteLabel !== '—' ? `SameSite=${sameSiteLabel}` : ''].filter(Boolean)
      : [`${sizeB} B`];
    const metaLine = `<div class="meta-line">${escHtml(metaParts.join(' · '))}</div>`;
    const fieldRows = isCk ? [
      ['Name', item.name],
      ['Value', item.value || ''],
      ['Domain', item.domain || '—'],
      ['Path', item.path || '/'],
      ['Expires / Max-Age', expiryLabel],
      ['Size', `${sizeB} bytes`],
      ['HttpOnly', item.httpOnly ? '✓' : '—'],
      ['Secure', item.secure ? '✓' : '—'],
      ['SameSite', sameSiteLabel],
      ['Partition key', partitionLabel],
      ['Cross-site ancestor', crossLabel],
      ['Host-only', item.hostOnly ? 'Yes' : 'No'],
    ] : [
      ['Name', item.name],
      ['Value', item.value || ''],
      ['Domain', Utils.getDomainFromUrl(currentTab.url)],
      ['Size', `${sizeB} bytes`],
      ['Type', isSs ? 'Session Storage' : 'Local Storage'],
    ];
    const detailHtml = `<div class="row-detail" style="display:none"><div class="detail-head"><span>Details — click a value to copy</span><button class="detail-copyall" type="button">Copy JSON</button></div>${fieldRows.map(([l, v]) => `<div class="drow"><span class="dlabel">${escHtml(l)}</span><span class="dval" data-label="${escHtml(l)}">${escHtml(String(v))}</span></div>`).join('')}</div>`;

    const row = document.createElement('div');
    row.className = 'data-row';
    row.style.animationDelay = `${idx * 22}ms`;

    row.innerHTML = `
      <div class="row-left">
        <div class="row-meta">
          ${badge}
          <span class="row-key">${escHtml(item.name)}</span>
          ${domainHint}
        </div>
        <div class="row-val" title="Click for all fields">${escHtml(preview)}</div>
        ${metaLine}
      </div>
      ${detailHtml}
      <div class="row-actions">
        <button class="row-act" title="Copy value">
          <span class="material-symbols-rounded" aria-hidden="true">content_copy</span>
        </button>
        <button class="row-act" title="Edit">
          <span class="material-symbols-rounded" aria-hidden="true">edit</span>
        </button>
        ${isSs ? `<button class="row-act" title="Clone entry"><span class="material-symbols-rounded" aria-hidden="true">file_copy</span></button>` : ''}
        <button class="row-act danger" title="Delete">
          <span class="material-symbols-rounded" aria-hidden="true">delete</span>
        </button>
      </div>`;

    const valEl  = row.querySelector('.row-val');
    const btnCopy = row.querySelector('[title="Copy value"]');
    const btnEdit = row.querySelector('[title="Edit"]');
    const btnDel  = row.querySelector('[title="Delete"]');
    const btnClone = row.querySelector('[title="Clone entry"]');

    // Click row / value to expand the full DevTools-style detail panel
    const detailEl = row.querySelector('.row-detail');
    let detailOpen = false;
    const toggleDetail = () => {
      detailOpen = !detailOpen;
      detailEl.style.display = detailOpen ? 'block' : 'none';
    };
    valEl.addEventListener('click', e => { e.stopPropagation(); toggleDetail(); });
    row.querySelector('.row-left').addEventListener('click', toggleDetail);
    detailEl.querySelectorAll('.dval').forEach(el => el.addEventListener('click', e => {
      e.stopPropagation();
      navigator.clipboard.writeText(el.textContent);
      toast(`Copied ${el.dataset.label}`, 'success');
    }));
    detailEl.querySelector('.detail-copyall').addEventListener('click', e => {
      e.stopPropagation();
      const obj = isCk
        ? {
            name: item.name, value: item.value || '', domain: item.domain || '', path: item.path || '/',
            secure: !!item.secure, httpOnly: !!item.httpOnly, sameSite: item.sameSite || 'unspecified',
            session: !!item.session, hostOnly: !!item.hostOnly,
            expirationDate: item.expirationDate || null, size: sizeB, partitionKey: item.partitionKey || null
          }
        : { type: isSs ? 'sessionStorage' : 'localStorage', name: item.name, value: item.value || '', size: sizeB };
      navigator.clipboard.writeText(JSON.stringify(obj, null, 2));
      toast('Copied JSON', 'success');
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

    // Clone (Session Storage rows): duplicate with a _copy suffix
    btnClone?.addEventListener('click', async e => {
      e.stopPropagation();
      try {
        const existing = new Set(Object.keys(ssData));
        let cloneName = `${item.name}_copy`;
        let n = 2;
        while (existing.has(cloneName)) cloneName = `${item.name}_copy${n++}`;
        await StorageService.setSessionStorageItem(currentTab.id, cloneName, item.value || '');
        toast(`Cloned as "${cloneName}"`, 'success');
        await loadData();
      } catch (err) { toast('Clone failed', 'error'); }
    });

    // Delete
    btnDel.addEventListener('click', async e => {
      e.stopPropagation();
      const ok = await confirmDelete(
        `Delete "${item.name}"?`,
        'This will permanently remove this item from the site.'
      );
      if (!ok) return;
      try {
        if (item._type === 'cookie') await StorageService.deleteCookie(StorageService.getCookieUrl(item) || currentTab.url, item.name);
        else if (item._type === 'localStorage') await StorageService.deleteLocalStorageItem(currentTab.id, item.name);
        else if (item._type === 'sessionStorage') await StorageService.deleteSessionStorageItem(currentTab.id, item.name);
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
    openEditor(null, currentView === 'localStorage' ? 'localStorage' : currentView === 'sessionStorage' ? 'sessionStorage' : 'cookie')
  );

  // Delete All
  $('btn-delete-all').addEventListener('click', async () => {
    const isCookieView = currentView === 'cookies';
    const isLsView     = currentView === 'localStorage';
    const isSsView     = currentView === 'sessionStorage';
    const isBoth       = currentView === 'both';

    const cookieCount  = cookiesData.length;
    const lsCount      = Object.keys(lsData).length;
    const ssCount      = Object.keys(ssData).length;

    let what = '';
    let count = 0;
    if (isCookieView)  { what = `${cookieCount} cookie${cookieCount !== 1 ? 's' : ''}`;      count = cookieCount; }
    else if (isLsView) { what = `${lsCount} local storage item${lsCount !== 1 ? 's' : ''}`;  count = lsCount; }
    else if (isSsView) { what = `${ssCount} session storage item${ssCount !== 1 ? 's' : ''}`; count = ssCount; }
    else {
      count = cookieCount + lsCount + ssCount;
      let parts = [];
      if (cookieCount) parts.push(`${cookieCount} cookie${cookieCount !== 1 ? 's' : ''}`);
      if (lsCount) parts.push(`${lsCount} local storage item${lsCount !== 1 ? 's' : ''}`);
      if (ssCount) parts.push(`${ssCount} session storage item${ssCount !== 1 ? 's' : ''}`);
      what = parts.join(', ');
    }

    if (count === 0) { toast('Nothing to delete', ''); return; }

    const ok = await confirmDelete(
      'Delete All',
      `Permanently delete ${what} for this site?\nThis action cannot be undone.`
    );
    if (!ok) return;

    try {
      const tasks = [];
      if (isCookieView || isBoth) {
        for (const c of cookiesData) tasks.push(StorageService.deleteCookie(StorageService.getCookieUrl(c) || currentTab.url, c.name));
      }
      if (isLsView || isBoth) {
        for (const k of Object.keys(lsData)) tasks.push(StorageService.deleteLocalStorageItem(currentTab.id, k));
      }
      if (isSsView || isBoth) {
        for (const k of Object.keys(ssData)) tasks.push(StorageService.deleteSessionStorageItem(currentTab.id, k));
      }
      await Promise.all(tasks);
      toast(`Deleted ${count} item${count !== 1 ? 's' : ''}`, 'success');
      await loadData();
    } catch (err) {
      toast('Delete failed: ' + err.message, 'error');
    }
  });

  // JSON modal (Variant 7 — Document Card): mode + validation helpers
  const jsonModal = $('json-modal');
  const jsonExportEl = $('json-export-content');
  const jsonImportEl = $('json-editor-content');

  function setJsonMode(mode) {
    jsonModal.dataset.mode = mode;
    $('json-tab-export').classList.toggle('active', mode === 'export');
    $('json-tab-import').classList.toggle('active', mode === 'import');
    $('btn-json-download').style.display = mode === 'export' ? '' : 'none';
    $('btn-json-import').style.display = mode === 'export' ? 'none' : '';
    // Unified left button: Copy (export) / Upload (import)
    $('json-action-text').textContent = mode === 'export' ? 'Copy' : 'Upload';
    $('json-icon-copy').style.display = mode === 'export' ? '' : 'none';
    $('json-icon-upload').style.display = mode === 'export' ? 'none' : '';
    $('btn-json-action').dataset.mode = mode === 'export' ? 'copy' : 'upload';
  }

  function refreshExport(resetPeek = true) {
    const json = ImportExportService.generateExportJSON(currentTab.url, cookiesData, lsData, ssData, currentView);
    jsonExportEl.value = json;
    const domain = Utils.getDomainFromUrl(currentTab.url);
    $('json-export-filename').textContent = `${domain}-tokenstack.json`;
    let meta = '';
    try {
      const d = JSON.parse(json);
      const c = Array.isArray(d.cookies) ? d.cookies.length : 0;
      const l = d.localStorage ? Object.keys(d.localStorage).length : 0;
      const s = d.sessionStorage ? Object.keys(d.sessionStorage).length : 0;
      const bytes = new Blob([json]).size;
      const size = bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
      const parts = [`${c} cookies`, `${l} local items`];
      if ('sessionStorage' in d) parts.push(`${s} session items`);
      meta = `${parts.join(' · ')} · ${size}`;
    } catch { meta = ''; }
    $('json-export-meta').textContent = meta;
    if (resetPeek) {
      $('json-peek-area').classList.remove('open');
      $('json-peek-label').textContent = 'Peek inside';
    }
  }

  function validateJsonInput() {
    const text = jsonImportEl.value;
    const wrap = $('json-valid');
    const txt = $('json-valid-text');
    wrap.classList.remove('ok', 'err');
    if (!text.trim()) { txt.textContent = 'Paste JSON or drop a file to validate'; return; }
    try {
      const d = JSON.parse(text);
      if (!d.version || (!d.cookies && !d.localStorage && !d.sessionStorage)) throw new Error('Invalid TokenStack JSON file format.');
      const c = Array.isArray(d.cookies) ? d.cookies.length : 0;
      const l = d.localStorage && typeof d.localStorage === 'object' ? Object.keys(d.localStorage).length : 0;
      const s = d.sessionStorage && typeof d.sessionStorage === 'object' ? Object.keys(d.sessionStorage).length : 0;
      const bytes = new Blob([text]).size;
      const size = bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
      wrap.classList.add('ok');
      const parts = [`${c} cookies`, `${l} local items`];
      if (d.sessionStorage) parts.push(`${s} session items`);
      txt.textContent = `Valid TokenStack JSON — ${parts.join(' · ')} · ${size}`;
    } catch (err) {
      wrap.classList.add('err');
      txt.textContent = err.message.startsWith('Invalid TokenStack') ? err.message : `Invalid JSON — ${err.message.slice(0, 60)}`;
    }
  }

  function loadJsonFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      jsonImportEl.value = ev.target.result;
      validateJsonInput();
      setJsonResult('');
      toast('File loaded', 'success');
    };
    reader.onerror = () => toast('Error reading file', 'error');
    reader.readAsText(file);
  }

  function setJsonResult(text, ok) {
    const r = $('json-result');
    r.textContent = text || '';
    r.classList.toggle('ok', !!text && ok);
    r.classList.toggle('err', !!text && !ok);
  }

  // Export
  $('btn-export').addEventListener('click', () => {
    refreshExport(true);
    setJsonMode('export');
    showOverlay('json-modal');
  });

  // Import
  $('btn-import').addEventListener('click', () => {
    setJsonMode('import');
    validateJsonInput();
    showOverlay('json-modal');
  });

  // Document Card mode tabs + peek toggle
  $('json-tab-export').addEventListener('click', () => { refreshExport(false); setJsonMode('export'); });
  $('json-tab-import').addEventListener('click', () => setJsonMode('import'));
  $('btn-json-peek').addEventListener('click', () => {
    const area = $('json-peek-area');
    area.classList.toggle('open');
    $('json-peek-label').textContent = area.classList.contains('open') ? 'Hide preview' : 'Peek inside';
  });

  // Import document card: click to browse, drag-and-drop to load
  const jsonDocImport = $('json-doc-import');
  jsonDocImport.addEventListener('click', () => $('json-file-upload').click());
  ['dragover', 'dragenter'].forEach(ev => jsonDocImport.addEventListener(ev, e => { e.preventDefault(); jsonDocImport.classList.add('drag'); }));
  ['dragleave', 'dragend'].forEach(ev => jsonDocImport.addEventListener(ev, () => jsonDocImport.classList.remove('drag')));
  jsonDocImport.addEventListener('drop', e => {
    e.preventDefault();
    jsonDocImport.classList.remove('drag');
    loadJsonFile(e.dataTransfer.files[0]);
  });
  jsonImportEl.addEventListener('input', () => { validateJsonInput(); setJsonResult(''); });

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
  $('setting-refresh')?.addEventListener('change', saveSettings);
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
      navigator.clipboard.writeText(jsonExportEl.value);
      toast('Copied', 'success');
    } else if (mode === 'upload') {
      $('json-file-upload').click();
    }
  });

  $('json-file-upload').addEventListener('change', (e) => {
    loadJsonFile(e.target.files[0]);
    e.target.value = '';
  });

  $('btn-json-download').addEventListener('click', () => {
    const domain = Utils.getDomainFromUrl(currentTab.url);
    ImportExportService.downloadJSON(jsonExportEl.value, `${domain}-tokenstack.json`);
    toast('Downloaded', 'success');
    if (globalThis.TokenStackReview) TokenStackReview.recordSuccess();
  });
  $('btn-json-import').addEventListener('click', async () => {
    const json = jsonImportEl.value;
    if (!json.trim()) return;
    const res = await ImportExportService.processImport(json, currentTab.url, currentTab.id, currentView);
    if (res.success) {
      const cCount = res.results.cookiesImported;
      const lsCount = res.results.localStorageImported;
      const ssCount = res.results.sessionStorageImported || 0;
      let msgParts = [];
      if (cCount > 0) msgParts.push(`${cCount} cookie${cCount !== 1 ? 's' : ''}`);
      if (lsCount > 0) msgParts.push(`${lsCount} local storage item${lsCount !== 1 ? 's' : ''}`);
      if (ssCount > 0) msgParts.push(`${ssCount} session storage item${ssCount !== 1 ? 's' : ''}`);
      
      const msg = msgParts.length > 0 ? `Imported ${msgParts.join(' and ')}` : 'Nothing was imported';
      toast(msg, 'success');
      if (msgParts.length > 0 && globalThis.TokenStackReview) TokenStackReview.recordSuccess();
      hideOverlay('json-modal');
      await loadData();
    } else {
      setJsonResult(`Import failed: ${res.error}`, false);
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
  settings.autoRefresh         = $('setting-refresh')?.checked ?? settings.autoRefresh;
  chrome.storage.local.set(settings);
}

// Wire up setting toggles to save immediately
$('setting-confirm').addEventListener('change', saveSettings);
$('setting-refresh')?.addEventListener('change', saveSettings);
['edit-name', 'edit-value', 'edit-domain', 'edit-path'].forEach(id =>
  $(id)?.addEventListener('input', updateEditSize));
$('edit-expiration')?.addEventListener('input', updateExpiryHint);

// ─── Overlay helpers ──────────────────────────────────────────────────────
function showOverlay(id) { $(id).classList.remove('hidden'); }
function hideOverlay(id) { $(id).classList.add('hidden'); }

// ─── Editor ───────────────────────────────────────────────────────────────
function normalizePartitionSite(raw) {
  let s = (raw || '').trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  try { return new URL(s).origin; } catch { return s; }
}

function updateExpiryHint() {
  const el = $('edit-expiry-human');
  if (!el) return;
  const v = $('edit-expiration').value;
  if (!v) { el.textContent = 'Session cookie (no expiry)'; return; }
  const d = new Date(parseFloat(v) * 1000);
  el.textContent = isNaN(d) ? 'Invalid timestamp' : d.toLocaleString();
}

function updateEditSize() {
  const el = $('edit-size');
  if (!el) return;
  const name = $('edit-name').value || '';
  const value = $('edit-value').value || '';
  if ($('edit-type').value === 'cookie') {
    el.value = Utils.cookieSize({ name, value, domain: $('edit-domain').value || '', path: $('edit-path').value || '/' }) + ' B';
  } else {
    el.value = Utils.storageSize(name, value) + ' B';
  }
}

function openEditor(item, type) {
  editingItem = item;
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
    $('edit-partition').value        = item?.partitionKey?.topLevelSite || '';
    $('edit-partition-cross').checked = !!item?.partitionKey?.hasCrossSiteAncestor;
  } else {
    cFields.style.display = 'none';
  }

  updateExpiryHint();
  updateEditSize();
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
      const domainValue = $('edit-domain').value.trim();
      const pathValue   = $('edit-path').value.trim() || '/';
      const secure      = $('edit-secure').checked;

      const oldCookieUrl = editingItem && editingItem.domain
        ? StorageService.getCookieUrl(editingItem)
        : currentTab.url;
      const cookieUrl = StorageService.getCookieUrl({
        domain: domainValue.replace(/^\./, ''),
        path: pathValue,
        secure
      }) || currentTab.url;

      if (oldName && oldName !== name) await StorageService.deleteCookie(oldCookieUrl, oldName);

      const exp = $('edit-expiration').value;
      const keepHostOnly = Boolean(editingItem?.hostOnly) && domainValue === editingItem.domain;
      const cookieObj = {
        url:    cookieUrl,
        name, value,
        domain: keepHostOnly ? undefined : (domainValue || undefined),
        path:   pathValue,
        secure,
        httpOnly: $('edit-httponly').checked,
        sameSite: $('edit-samesite').value === 'unspecified' ? undefined : $('edit-samesite').value,
        ...(exp ? { expirationDate: parseFloat(exp) } : {})
      };
      const partSite = normalizePartitionSite($('edit-partition').value);
      if (partSite) {
        cookieObj.partitionKey = {
          topLevelSite: partSite,
          hasCrossSiteAncestor: $('edit-partition-cross').checked
        };
      }
      await StorageService.setCookie(cookieObj);
    } else if (type === 'localStorage') {
      if (oldName && oldName !== name) await StorageService.deleteLocalStorageItem(currentTab.id, oldName);
      await StorageService.setLocalStorageItem(currentTab.id, name, value);
    } else if (type === 'sessionStorage') {
      if (oldName && oldName !== name) await StorageService.deleteSessionStorageItem(currentTab.id, oldName);
      await StorageService.setSessionStorageItem(currentTab.id, name, value);
    }
    editingItem = null;
    toast('Saved', 'success');
    hideOverlay('editor-modal');
    await loadData();
  } catch (err) { toast('Save failed: ' + err.message, 'error'); }
}

// ─── Custom Confirm Modal ────────────────────────────────────────────────
function confirmDelete(title, desc) {
  if (!settings.confirmBeforeDelete) return Promise.resolve(true);
  return customConfirm(title, desc);
}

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
    icon = `<span class="material-symbols-rounded" style="color:var(--c-accent)" aria-hidden="true">check_circle</span>`;
  } else if (type === 'error') {
    icon = `<span class="material-symbols-rounded" style="color:var(--c-red)" aria-hidden="true">error</span>`;
  } else if (type === 'warning') {
    icon = `<span class="material-symbols-rounded" style="color:#f59e0b" aria-hidden="true">warning</span>`;
  } else {
    icon = `<span class="material-symbols-rounded" style="opacity:.7" aria-hidden="true">info</span>`;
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
