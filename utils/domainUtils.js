// TokenStack - Domain utilities
//
// Cookie auth is often split across subdomains (for example, the page lives on
// student.example.com while the API tokens live on api.example.com). A cookie
// query by the active tab URL only sees the page origin, so these helpers are
// used to find the wider site a tab belongs to.

// Common multi-label public suffixes. This is intentionally a pragmatic subset
// (not the full Public Suffix List) so the extension stays dependency-free.
const MULTI_LABEL_SUFFIXES = new Set([
  'ac.uk', 'co.uk', 'gov.uk', 'ltd.uk', 'me.uk', 'net.uk', 'org.uk', 'plc.uk', 'sch.uk',
  'asn.au', 'com.au', 'edu.au', 'gov.au', 'id.au', 'net.au', 'org.au',
  'ac.nz', 'co.nz', 'govt.nz', 'net.nz', 'org.nz',
  'ac.in', 'co.in', 'edu.in', 'firm.in', 'gen.in', 'gov.in', 'ind.in', 'net.in', 'nic.in', 'org.in', 'res.in',
  'ac.jp', 'ad.jp', 'co.jp', 'ed.jp', 'go.jp', 'gr.jp', 'lg.jp', 'ne.jp', 'or.jp',
  'com.br', 'edu.br', 'gov.br', 'net.br', 'org.br',
  'com.mx', 'edu.mx', 'gob.mx', 'net.mx', 'org.mx',
  'com.ar', 'edu.ar', 'gob.ar', 'net.ar', 'org.ar',
  'com.co', 'edu.co', 'gov.co', 'net.co', 'org.co',
  'com.sg', 'edu.sg', 'gov.sg', 'net.sg', 'org.sg',
  'com.my', 'edu.my', 'gov.my', 'net.my', 'org.my',
  'ac.id', 'co.id', 'go.id', 'mil.id', 'net.id', 'org.id', 'sch.id', 'web.id',
  'com.ph', 'edu.ph', 'gov.ph', 'net.ph', 'org.ph',
  'com.vn', 'edu.vn', 'gov.vn', 'net.vn', 'org.vn',
  'com.tr', 'edu.tr', 'gov.tr', 'net.tr', 'org.tr',
  'co.za', 'edu.za', 'gov.za', 'net.za', 'org.za',
  'com.ng', 'edu.ng', 'gov.ng', 'net.ng', 'org.ng',
  'com.eg', 'edu.eg', 'gov.eg', 'net.eg', 'org.eg',
  'com.sa', 'edu.sa', 'gov.sa', 'net.sa', 'org.sa',
  'ac.ae', 'co.ae', 'com.ae', 'gov.ae', 'net.ae', 'org.ae',
  'ac.il', 'co.il', 'gov.il', 'net.il', 'org.il',
  'com.pk', 'edu.pk', 'gov.pk', 'net.pk', 'org.pk',
  'com.bd', 'edu.bd', 'gov.bd', 'net.bd', 'org.bd',
  'com.np', 'edu.np', 'gov.np', 'net.np', 'org.np',
  'com.lk', 'edu.lk', 'gov.lk', 'net.lk', 'org.lk',
  'com.tw', 'edu.tw', 'gov.tw', 'net.tw', 'org.tw',
  'com.hk', 'edu.hk', 'gov.hk', 'net.hk', 'org.hk',
  'com.cn', 'edu.cn', 'gov.cn', 'net.cn', 'org.cn',
  'ac.kr', 'co.kr', 'go.kr', 'net.kr', 'or.kr', 'org.kr',
  'com.ua', 'edu.ua', 'gov.ua', 'net.ua', 'org.ua',
  'com.ru', 'edu.ru', 'gov.ru', 'net.ru', 'org.ru',
  'com.pl', 'edu.pl', 'gov.pl', 'net.pl', 'org.pl',

  // Shared hosting / platform suffixes. Each tenant is effectively its own
  // site, so these must not be widened to the whole platform.
  'github.io', 'gitlab.io', 'bitbucket.io', 'pages.dev', 'workers.dev',
  'vercel.app', 'netlify.app', 'herokuapp.com', 'onrender.com', 'fly.dev',
  'railway.app', 'glitch.me', 'repl.co', 'replit.app', 'surge.sh', 'now.sh',
  'web.app', 'firebaseapp.com', 'appspot.com', 'blogspot.com',
  'wordpress.com', 'tumblr.com', 'wixsite.com', 'squarespace.com',
  'myshopify.com', 'readthedocs.io', 'neocities.org',
  'amazonaws.com', 'cloudfront.net', 'azurewebsites.net'
]);

const IPV4_RE = /^\d{1,3}(\.\d{1,3}){3}$/;

export function isIpAddress(hostname) {
  if (!hostname) return false;
  return IPV4_RE.test(hostname) || hostname.includes(':') || hostname.startsWith('[');
}

export function isLocalHost(hostname) {
  if (!hostname) return false;
  const host = hostname.toLowerCase();
  return host === 'localhost' || host.endsWith('.localhost') || host === '127.0.0.1' || host === '::1' || host === '[::1]';
}

/**
 * Best-effort eTLD+1 used to group sibling subdomains.
 * Returns the hostname itself for localhost and IP addresses.
 */
export function getRegistrableDomain(hostname) {
  if (!hostname) return null;
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (!host) return null;
  if (isLocalHost(host) || isIpAddress(host)) return host;

  const labels = host.split('.').filter(Boolean);
  if (labels.length <= 2) return labels.join('.');

  const lastTwo = labels.slice(-2).join('.');
  if (MULTI_LABEL_SUFFIXES.has(lastTwo)) {
    return labels.slice(-3).join('.');
  }
  return lastTwo;
}

/**
 * True when a domain is safe to pass to chrome.cookies.getAll({ domain }).
 * Single-label names (other than localhost) and known public suffixes would
 * match unrelated sites, so they are rejected.
 */
export function isQueryableDomain(hostname) {
  if (!hostname) return false;
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (isLocalHost(host) || isIpAddress(host)) return true;

  const labels = host.split('.').filter(Boolean);
  if (labels.length < 2) return false;
  return !MULTI_LABEL_SUFFIXES.has(host);
}

export function isSameSite(hostA, hostB) {
  if (!hostA || !hostB) return false;
  const a = hostA.toLowerCase();
  const b = hostB.toLowerCase();
  if (a === b) return true;
  const domainA = getRegistrableDomain(a);
  const domainB = getRegistrableDomain(b);
  return Boolean(domainA && domainB && domainA === domainB);
}

/**
 * True when the cookie domain applies to the host (domain-match, RFC 6265).
 */
export function domainMatches(hostname, cookieDomain) {
  if (!hostname || !cookieDomain) return false;
  const host = hostname.toLowerCase();
  const domain = cookieDomain.toLowerCase().replace(/^\./, '');
  return host === domain || host.endsWith('.' + domain);
}
