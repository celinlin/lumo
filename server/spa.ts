/**
 * Which paths the single-page app really answers. The server sends index.html for all of them; for any other path it
 * still sends index.html (the app then shows its 404 page) but with the HTTP status 404, so crawlers and link checkers
 * see a real "not found". Deep links keep working: every /app/... path and every public page below is a known route.
 * Keep this list in step with the <Routes> of src/App.tsx (tests/site.test.ts checks both).
 */
export const PUBLIC_PAGES = ['/', '/decouvrir', '/login', '/signup', '/cgu', '/confidentialite', '/mentions-legales'] as const;
const OTHER_PAGES = ['/onboarding'];

export function isAppRoute(path: string) {
  const p = path.length > 1 ? path.replace(/\/+$/, '') : path;
  if ((PUBLIC_PAGES as readonly string[]).includes(p) || OTHER_PAGES.includes(p)) return true;
  // The signed-in space: its sub-routes carry ids (/app/apply/:id, /app/studio/:docId…), the app handles unknown ones.
  return p === '/app' || p.startsWith('/app/');
}

/** Status for the HTML fallback: 200 for an app route, 404 otherwise (missing files under /assets included). */
export const fallbackStatus = (path: string) => (isAppRoute(path) ? 200 : 404);
