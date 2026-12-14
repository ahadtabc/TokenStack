'use strict';

/**
 * TokenStack — review prompt
 *
 * Why this exists: since Aug 2026 the Chrome Web Store weights RECENT reviews.
 * With 2 ratings, one stale 1-star is permanent damage. This asks a happy user
 * at a moment they're actually happy, and never asks twice more than once.
 *
 * Policy-safe by design:
 *  - no incentive, no reward, no gating of features
 *  - dismissible, and it stops permanently after two dismissals
 *  - never blocks the UI; it renders as a single row you can drop anywhere
 *
 * Integration: add <script src="review-prompt.js"></script> to popup.html
 * (MV3 forbids inline scripts). No new manifest permissions — it only uses
 * chrome.storage.local, which your extension already has.
 */

(function () {
  const STORE_URL =
    'https://chromewebstore.google.com/detail/kfpedmkbcpipmdocaghiimogndoihkje';

  const KEY = 'ts_review_prompt';
  const DAY = 24 * 60 * 60 * 1000;

  const CONFIG = {
    minDaysInstalled: 7,   // don't ask a brand-new user
    minSuccesses: 3,       // 3 successful exports/imports/edits
    snoozeDays: 45,
    maxPrompts: 2,         // after 2 dismissals, never again
  };

  async function getState() {
    const stored = await chrome.storage.local.get(KEY);
    let s = stored[KEY];

    if (!s) {
      s = {
        installedAt: Date.now(),
        successes: 0,
        prompts: 0,
        snoozedUntil: 0,
      };
      await chrome.storage.local.set({ [KEY]: s });
    }
    return s;
  }

  async function saveState(s) {
    await chrome.storage.local.set({ [KEY]: s });
  }

  /**
   * Call this after something actually worked — export finished, import
   * restored, edit saved. Not on popup open, not on click.
   */
  async function recordSuccess() {
    const s = await getState();
    s.successes = (s.successes || 0) + 1;
    await saveState(s);
  }

  function isEligible(s) {
    if (!s) return false;
    if ((s.prompts || 0) >= CONFIG.maxPrompts) return false;
    if ((s.successes || 0) < CONFIG.minSuccesses) return false;
    if (Date.now() - s.installedAt < CONFIG.minDaysInstalled * DAY) return false;
    if (Date.now() < (s.snoozedUntil || 0)) return false;
    return true;
  }

  function makeButton(label, className) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = className;
    b.textContent = label;
    return b;
  }

  function buildRow(state, onResolved) {
    const row = document.createElement('div');
    row.setAttribute('role', 'region');
    row.setAttribute('aria-label', 'Review TokenStack');
    row.style.cssText = [
      'display:flex',
      'align-items:center',
      'gap:8px',
      'padding:8px 10px',
      'border-top:1px solid rgba(128,128,128,.25)',
      'font:12px/1.35 system-ui,-apple-system,Segoe UI,sans-serif',
      'color:inherit',
    ].join(';');

    const text = document.createElement('span');
    text.textContent = 'Finding TokenStack useful?';
    text.style.cssText = 'flex:1;min-width:0;opacity:.85';

    const rate = makeButton('Rate it', '');
    rate.style.cssText = [
      'border:0',
      'border-radius:6px',
      'padding:5px 10px',
      'cursor:pointer',
      'font:inherit',
      'font-weight:600',
      'background:#2563eb',
      'color:#fff',
      'white-space:nowrap',
    ].join(';');

    const later = makeButton('Not now', '');
    later.style.cssText = [
      'border:0',
      'background:transparent',
      'cursor:pointer',
      'font:inherit',
      'opacity:.6',
      'padding:5px 6px',
      'white-space:nowrap',
    ].join(';');

    rate.addEventListener('click', async function () {
      await chrome.tabs.create({ url: STORE_URL });
      const s = await getState();
      s.prompts = (s.prompts || 0) + 1;
      s.snoozedUntil = Date.now() + CONFIG.snoozeDays * DAY;
      await saveState(s);
      row.remove();
      onResolved();
    });

    later.addEventListener('click', async function () {
      const s = await getState();
      s.prompts = (s.prompts || 0) + 1;
      s.snoozedUntil = Date.now() + CONFIG.snoozeDays * DAY;
      await saveState(s);
      row.remove();
      onResolved();
    });

    row.append(text, rate, later);
    return row;
  }

  /**
   * Mounts the prompt into `container` if eligible, otherwise leaves it empty.
   * Safe to call on every popup open.
   */
  async function maybeShow(container) {
    if (!container) return false;
    const s = await getState();
    if (!isEligible(s)) return false;

    container.replaceChildren(
      buildRow(s, function () {
        container.replaceChildren();
      })
    );
    return true;
  }

  // Escape hatch for testing: window.TokenStackReview.reset()
  async function reset() {
    await chrome.storage.local.remove(KEY);
  }

  globalThis.TokenStackReview = { recordSuccess, maybeShow, reset, CONFIG };
})();
