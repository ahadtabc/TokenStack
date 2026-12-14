# Security policy

TokenStack can read and write cookies, which means a vulnerability here is
worth taking seriously. Thank you for looking.

## Reporting

**Do not open a public issue for a security problem.**

Open a private report via the repository's **Security** tab →
**Report a vulnerability**. If that's unavailable, email
`ahadtabc@gmail.com` with `SECURITY` in the subject.

Please include:

- what the issue allows an attacker to do
- the affected version or commit
- reproduction steps, ideally with a minimal page that triggers it
- whether it requires the user to visit a malicious site, or works passively

## What I'll do

- Acknowledge within **72 hours**
- Tell you whether I consider it in scope, and my rough timeline
- Credit you in the fix commit and the release notes, unless you'd rather not be named

I'm a solo maintainer, so I won't promise a same-day patch. I will tell you
honestly where it stands.

## In scope

- Any path where cookie or storage data leaves the browser
- Reading data from a tab or origin the user did not invoke the extension on
- Injection into the popup's context
- Permission escalation through the manifest
- Anything that lets a malicious web page control or read extension state

## Out of scope

- **The design itself.** This is a tool that reads and writes cookies; a user
  with local access to their own cookies is the intended use case, not a bug.
- Requires the attacker to already have local code execution or full DevTools access
- Chrome platform issues (report those to the Chromium project)
- Missing security headers on the privacy policy page, which hosts no data

## Verify it yourself

The audit commands in the [README](README.md#why-you-can-trust-this) are the
fastest way to check the core claim — that nothing is transmitted. If they
return anything unexpected, that's a bug I want to hear about.
