/** Deep link map (§6.9). Parsing is pure and unit-testable. */

export type Route =
  | { name: 'dashboard' }
  | { name: 'pay' }                    // scanner
  | { name: 'payRequest'; requestId: string }
  | { name: 'requestNew' }
  | { name: 'alerts' }
  | { name: 'alert'; id: string }
  | { name: 'revoke'; mint: string; delegate: string }
  | { name: 'settings' }
  | { name: 'history' }
  | { name: 'markets' };

export function parseDeepLink(url: string | null | undefined): Route | null {
  if (!url) return null;
  let path = '';
  const m = url.match(/^pocketspend:\/\/([^?]*)/);
  if (m) path = m[1];
  else {
    // tolerate https-style expo links in dev
    const i = url.indexOf('://');
    if (i >= 0) path = url.slice(i + 3).split('/').slice(1).join('/');
  }
  const q = new URLSearchParams(url.split('?')[1] ?? '');
  const seg = path.split('/').filter(Boolean);
  const head = seg[0];
  switch (head) {
    case 'dashboard': return { name: 'dashboard' };
    case 'pay': {
      const requestId = q.get('request');
      return requestId ? { name: 'payRequest', requestId } : { name: 'pay' };
    }
    case 'request':
      return seg[1] === 'new' ? { name: 'requestNew' } : null;
    case 'alerts': return { name: 'alerts' };
    case 'alert': return seg[1] ? { name: 'alert', id: seg[1] } : null;
    case 'revoke': return seg[1] && seg[2] ? { name: 'revoke', mint: seg[1], delegate: seg[2] } : null;
    case 'settings': return { name: 'settings' };
    case 'history': return { name: 'history' };
    case 'markets': return { name: 'markets' };
    default: return null;
  }
}
