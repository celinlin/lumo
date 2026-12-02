/**
 * Route chunk prefetch: nav links warm their page's code on hover / focus / touchstart,
 * so the tap itself feels instant. import() is cached by the bundler: calling it twice is free.
 */
const ROUTES: Record<string, () => Promise<unknown>> = {
  '/app/discover': () => import('@/pages/Discover'),
  '/app/apply': () => import('@/pages/Apply'),
  '/app/lumo': () => import('@/pages/Activity'),
  '/app/activity': () => import('@/pages/Activity'),
  '/app/profile/settings': () => import('@/pages/Settings'),
  '/app/profile': () => import('@/pages/Profile'),
  '/app/settings': () => import('@/pages/Settings'),
  '/app/admin': () => import('@/pages/Admin'),
  '/app/inbox': () => import('@/pages/Inbox'),
  '/login': () => import('@/pages/Auth'),
  '/signup': () => import('@/pages/Auth'),
};
const done = new Set<string>();
export function prefetchRoute(path: string) {
  const key = Object.keys(ROUTES).find((k) => path === k || path.startsWith(`${k}/`) || path.startsWith(`${k}?`));
  if (!key || done.has(key)) return;
  done.add(key);
  ROUTES[key]().catch(() => done.delete(key));
}
/** Props to spread on a link: prefetch on intent. */
export const prefetchProps = (path: string) => ({ onMouseEnter: () => prefetchRoute(path), onFocus: () => prefetchRoute(path), onTouchStart: () => prefetchRoute(path) });
