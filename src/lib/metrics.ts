import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Cookieless, first-party audience (server/routes/metrics.ts): one beacon per route change, plus the steps of the
 * visitor funnel. Nothing is stored in the browser and no identifier is sent. Visitors whose browser says
 * « Do Not Track » or « Global Privacy Control » are not counted. Failures are ignored: measuring never gets in the way.
 */
const optedOut = () => {
  try {
    const n = navigator as Navigator & { globalPrivacyControl?: boolean; msDoNotTrack?: string };
    return n.globalPrivacyControl === true || n.doNotTrack === '1' || (window as any).doNotTrack === '1' || n.msDoNotTrack === '1';
  } catch {
    return false;
  }
};
const off = () => import.meta.env.VITE_STATIC_PREVIEW === 'true' || optedOut();

function send(url: string, body: unknown) {
  fetch(url, { method: 'POST', keepalive: true, credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-requested-with': 'lumo' }, body: JSON.stringify(body) }).catch(() => {});
}

let first = true;
/** Mount once inside the router. The first view of a page load is the « entry » (it carries the referring site). */
export function usePageviews() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (off()) return;
    const entry = first;
    first = false;
    send('/api/metrics/pageview', { path: pathname, entry, ...(entry && document.referrer ? { referrer: document.referrer } : {}) });
  }, [pathname]);
}

const sent = new Set<string>();
/** A funnel step, counted once per page load at most. */
export function trackStep(step: 'feed_shown' | 'gate_shown') {
  if (off() || sent.has(step)) return;
  sent.add(step);
  send('/api/metrics/step', { step });
}
