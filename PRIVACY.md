# Privacy policy

**TokenStack collects nothing.**

Last updated: 14 December 2026

## Summary

TokenStack is a local browser utility. It has no server, no account system, and
no analytics. Your cookies and storage data never leave your device.

## What TokenStack accesses

To do its job, the extension reads and writes the following for the site in your
active tab, and only while the popup is open:

- cookies
- local storage
- session storage

This data is displayed to you and modified only when you explicitly edit it.
It is written to disk in exactly one case: when you click **Export**, at which
point a JSON file is saved wherever you choose.

## What TokenStack does not do

- No data is transmitted anywhere. There are no network requests in the extension.
- No analytics, telemetry, crash reporting, or usage statistics.
- No account, sign-in, or identifier.
- No advertising, and no data sold or shared with third parties.
- No remote configuration or remotely hosted code.
- No reading of page content, form data, or keystrokes.

## Data retention

Extension state is stored in `chrome.storage.local` on your machine and consists
of UI preferences and, if the review prompt is enabled, a small counter used to
avoid asking more than twice. Uninstalling the extension deletes it.

Exported files are yours, stored wherever you save them. TokenStack keeps no copy.

## Permissions

| Permission | Purpose |
|---|---|
| `cookies` | Read, write, and delete cookies — the core function |
| `storage` | Access local and session storage; remember UI preferences |
| `tabs` | Determine the active tab so the popup knows which site to display |
| `activeTab` | Scoped access to the current tab when you invoke the extension |

## Children

Not directed at anyone under 13, and no data is collected from anyone of any age.

## Changes

If this policy ever changes — for example if a future version adds an optional
feature that requires a network request — this page will say so, the change will
be called out in the release notes, and it will be opt-in.

## Contact

`ahadtabc@gmail.com`

Source: [github.com/ahadtabc/TokenStack](https://github.com/ahadtabc/TokenStack)

The Chrome Web Store privacy disclosure for this extension is at
[the listing page](https://chromewebstore.google.com/detail/kfpedmkbcpipmdocaghiimogndoihkje).
