# TokenStack

<p align="center">
  <img src="icons/logo.png" alt="TokenStack logo" width="96">
</p>

<p align="center"><strong>Control Browser Storage Like Never Before.</strong></p>

TokenStack is a Manifest V3 browser extension (v1.3.0) for inspecting, editing,
exporting, and importing the **Cookies** and **Local Storage** of the active tab —
in one fast, ultra-slim (340×460), DevTools-style popup.

> Formerly known as **DataHeist**, rebranded to TokenStack in v1.3.0.

## ✨ Features

- **Unified storage view** — All, Cookies, and Local Storage for the active tab,
  switched from the side rail, with live `ck` / `ls` counts in the header.
- **Site-wide cookie capture** — not just the page origin. TokenStack also finds
  parent-domain cookies (e.g. `.example.com`), cookies on the page host, and
  cookies on same-site sibling hosts the page has talked to (e.g.
  `api.example.com`, discovered via resource timing and the registrable domain).
  Cookie rows show the domain each cookie belongs to.
- **DevTools-style details** — click any row to expand it. Cookies show Name,
  Value, Domain, Path, Expires / Max-Age, Size, HttpOnly, Secure, SameSite,
  Partition key, Cross-site ancestor, and Host-only. Click any value to copy it,
  or hit **Copy JSON** for the complete record.
- **Full cookie editor** — create or edit entries with Domain, Path, Expiry
  (Unix timestamp with a human-readable preview), Secure, HttpOnly, SameSite,
  and Partition Key (top-level site + cross-site ancestor). Size is computed
  live as you type, and renaming an entry removes the old one.
- **Smart filtering** — live search across keys and values, plus a manual
  refresh button.
- **Import & Export** — back up or move storage as structured JSON: copy it,
  download it as `<domain>-tokenstack.json`, paste it back, or upload a `.json`
  file. Cookies are restored against their own domain and path, with host-only,
  SameSite, expiry, store, and partition-key attributes preserved.
- **Bulk delete** — delete everything visible in the current view (All /
  Cookies / Local), guarded by a confirmation prompt you can turn off in
  Settings.
- **Themes** — Light, Dark, and Auto (follows your system preference, including
  live changes while the popup is open), with soft neumorphic surfaces throughout.
- **Popup hardening** — right-click is blocked in the popup except in text
  fields (where a small Cut / Copy / Paste / Select All / Copy All menu is
  provided), and DevTools/view-source shortcuts are intercepted inside the popup.
- **Zero build step, zero dependencies** — plain HTML, CSS, and ES-module
  JavaScript using Chrome extension APIs. No framework, no bundler, no backend.

## 🚀 Installation

1. Download this repository and extract it (the folder name doesn't matter).
2. Open Google Chrome — or any Chromium-based browser (Edge, Brave, Arc, …) —
   and go to `chrome://extensions/`.
3. Enable **Developer mode** (top-right corner).
4. Click **Load unpacked** and select the folder containing `manifest.json`
   (this repository's root).
5. Pin TokenStack to your toolbar and click its icon on any `http`/`https` page
   to start managing that site's storage.

To update after pulling new code, come back to `chrome://extensions/` and click
the reload icon on the TokenStack card.

## 🧭 Usage

### View & inspect

- Open the popup on a tab → its domain and cookie/local-storage counts appear at
  the top.
- Use the rail to switch between **All**, **Cookies**, and **Local**.
- Click a row (or its value) to expand the full detail panel. Click any field
  value to copy it, or use **Copy JSON** to copy the whole record.
- Use the copy icon on a row to copy just its value.

### Create & edit

- Click **+ New entry** (it defaults to a cookie, or to Local Storage if you're
  in the Local view), or the edit icon on any row.
- For cookies you can set Domain, Path, Expiry, Secure, HttpOnly, SameSite,
  and Partition Key. Scheme-less partition sites like `example.com` are
  normalized to `https://example.com`. The computed **Size** updates live.

### Delete

- Delete a single row with its trash icon, or click **Delete all** in the
  footer to wipe everything in the current view.
- Deletion prompts can be disabled in **Settings → Confirm Deletions**.

### Export & Import

- **Export** (rail) generates JSON for the current view — Copy it to the
  clipboard or Download it. Import is the mirror image: paste JSON or click
  **Upload** to load a `.json` file, then **Import**.

Export format (v1):

```json
{
  "version": 1,
  "website": "www.example.com",
  "exportedAt": "2026-12-10T00:00:00.000Z",
  "cookies": [
    {
      "name": "session_id",
      "value": "eyJ…",
      "domain": ".example.com",
      "path": "/",
      "secure": true,
      "httpOnly": true,
      "sameSite": "no_restriction",
      "session": false,
      "hostOnly": false,
      "expirationDate": 1767225600
    }
  ],
  "localStorage": {
    "auth_token": "eyJ…"
  }
}
```

Cookie objects carry the fields reported by the Chrome Cookies API, so imports
can faithfully restore them on the right host. Only the sections relevant to
the current view are exported/imported.

### Settings

- **Confirm Deletions** — prompt before every delete (default: on).
- **Theme** — Auto, Dark, or Light. Settings persist in `chrome.storage.local`.

## 🔐 Permissions & Privacy

| Permission | Why TokenStack needs it |
|---|---|
| `cookies` | Read, create, edit, and delete cookies for the active site. |
| `storage` | Persist your settings (theme, confirm-before-delete). |
| `activeTab` | Act on the tab you clicked the icon on. |
| `scripting` | Inject the content script into the active tab on demand to read/write Local Storage. |
| Host permissions (`<all_urls>`) | Cookies and Local Storage can live on any site the extension is used on. |

**Privacy:** there is no server, account, analytics, or telemetry in the code —
storage data is read from, and written back to, the page you're viewing, and
exports only leave the browser when you copy or download them. All fonts are
self-hosted in `fonts/`, so opening the popup makes **no network requests at
all**. Treat exported JSON like a password file: it may contain live session
tokens.

### Verify it yourself

```bash
# no network APIs anywhere in the JS
grep -rnE "fetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource" --include=*.js .

# no external assets (fonts, CDNs) in the markup or styles
grep -rnE "fonts\.googleapis|fonts\.gstatic|cdn\." --include=*.html --include=*.css .
```

Both should return nothing. If either finds something, that's a bug worth
reporting.

## 🗂️ Project Structure

```
DataHeist/                  (repo root — select this folder for "Load unpacked")
├── manifest.json           MV3 manifest: permissions, popup, service worker
├── background.js           Service worker: active-tab lookup, install defaults
├── popup.html              Popup markup (rail, list, editor/settings/JSON modals)
├── popup.css               Design system: dark/light themes, components
├── popup.js                UI logic: rendering, editor, details, toasts, settings
├── content.js              Injected on demand: Local Storage + resource origins
├── services/
│   ├── storageService.js   Cookie aggregation/deduping, Local Storage bridge
│   └── importExportService.js  Export JSON generation, import/restore logic
├── utils/
│   ├── domainUtils.js      Site grouping: registrable domain, same-site checks
│   └── helpers.js          Sizes, expiry/SameSite labels, truncation
└── icons/
    ├── logo.png            Extension icon (16/48/128)
    └── logo.svg            Clay Layers logo source
```

## 🛠️ Development

No build step or package manager — it's a plain unpacked extension.

1. Edit the files above.
2. Reload the extension at `chrome://extensions/` (reload icon on its card).
3. Reopen the popup to test.

## ⚠️ Limitations

- Works on `http`/`https` pages. Browser-internal pages (e.g. `chrome://`,
  the Web Store) can't be scripted, so they show no data.
- Local Storage is per active-tab origin; there is no cross-origin Local
  Storage view (cookies, by contrast, are gathered site-wide).
- Sibling-subdomain cookie discovery is best-effort: parent domains, the page
  host, same-site origins seen in resource timing, and the registrable domain.
  The public-suffix handling uses a pragmatic built-in subset (including common
  multi-label suffixes like `co.uk` and shared-hosting suffixes like
  `github.io`) rather than the full Public Suffix List, to stay
  dependency-free — exotic suffixes may group hosts imperfectly.
- The popup's anti-inspect measures (blocked right-click/shortcuts) are a
  deterrent inside the popup only; they don't protect data anywhere else.

## 🩹 Troubleshooting

- **"No data found for this site."** — Make sure the tab is `http`/`https`,
  then hit the refresh button in the popup. If the content script can't be
  injected (restricted page), Local Storage will be empty.
- **Import failed / "Invalid TokenStack JSON file format."** — The file must be
  a TokenStack v1 export: an object with a `version` field and at least one of
  `cookies` or `localStorage`.
- **A cookie didn't save or restore.** — Check that Domain/Path are valid for
  the site and that a `Secure` cookie's URL matches its domain. The error is
  shown in the popup's toast.
- **Can't paste into a field.** — Ctrl+V always works; right-click in text
  fields also offers the built-in Paste menu item.

## 📜 Changelog

### 1.3.0

- Rebranded from DataHeist to **TokenStack**, with a new layered-hex logo.
- **Split Rail UI**: black side rail (All / Cookies / Local / Export / Import /
  Settings) with a clean content pane; light-theme readability fixed throughout.
- **Full DevTools-style cookie fields**: expand any row to see and click-copy
  Name, Value, Domain, Path, Expires, Size, HttpOnly, Secure, SameSite,
  Partition key, cross-site ancestor, and host-only — plus Copy JSON of the
  complete record.
- **Editor upgrades**: live computed Size, human-readable expiry preview, and
  Partition Key editing (restored faithfully on import).
- Audit fixes: "Confirm Deletions" setting respected, scheme-less partition
  domains normalized, dead Auto-Refresh setting removed, content-script
  re-injection guard, and a clean console.

### 1.2.5

- Cookie export covers the whole site: the active page origin, parent-domain
  cookies, path-scoped cookies, and same-site API subdomains such as
  `api.example.com`.
- Import restores each cookie against its own domain and path, and preserves
  host-only cookies.
- Cookie rows display their domain; editing/deleting a cookie on a sibling
  subdomain targets the correct host.

## 🛠️ Built With

- **HTML5 & CSS3** — custom design system, no heavy frameworks.
- **Vanilla JavaScript (ES modules)** — Chrome extension APIs
  (`cookies`, `tabs`, `scripting`, `storage`).
- **Self-hosted fonts** — `Inter`, `JetBrains Mono`, and `Oxanium` for type;
  `Material Symbols Rounded` (subsetted to the icons used, bundled in `fonts/`)
  for all icons — filled in the rail, outlined for actions and dialogs.

## 👨‍💻 Author

Built with ❤️ by **4H4D**.
