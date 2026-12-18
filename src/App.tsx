import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { I18nProvider } from '@/i18n';
import { SessionProvider, useSession } from '@/lib/session';
import { ToastProvider, Loading } from '@/components/ui';
import { AppShell } from '@/components/AppShell';
import { AgentMark } from '@/components/Agent';
import { CookieNotice } from '@/components/CookieNotice';
import { usePageviews } from '@/lib/metrics';

const Landing = lazy(() => import('@/pages/Landing'));
const PreviewGate = lazy(() => import('@/pages/PreviewGate'));
/** GitHub Pages build: landing only, everything that needs the server explains how to launch it. */
const STATIC_PREVIEW = import.meta.env.VITE_STATIC_PREVIEW === 'true';
const Auth = lazy(() => import('@/pages/Auth'));
const Onboarding = lazy(() => import('@/pages/Onboarding'));
const Decouvrir = lazy(() => import('@/pages/Decouvrir'));
const Discover = lazy(() => import('@/pages/Discover'));
const Apply = lazy(() => import('@/pages/Apply'));
const ApplicationDetail = lazy(() => import('@/pages/ApplicationDetail'));
const ResumeStudio = lazy(() => import('@/pages/ResumeStudio'));
const Activity = lazy(() => import('@/pages/Activity'));
const Interview = lazy(() => import('@/pages/Interview'));
const Profile = lazy(() => import('@/pages/Profile'));
const Settings = lazy(() => import('@/pages/Settings'));
const Admin = lazy(() => import('@/pages/Admin'));
const Legal = lazy(() => import('@/pages/Legal'));
const NotFound = lazy(() => import('@/pages/NotFound'));

/** Mounted once inside the router: the cookieless page-view beacon (src/lib/metrics.ts). */
function Pageviews() {
  usePageviews();
  return null;
}

function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <AgentMark state="searching" size={48} />
    </div>
  );
}

function RequireAuth({ children, allowOnboarding }: { children: ReactNode; allowOnboarding?: boolean }) {
  const { me, loading } = useSession();
  const loc = useLocation();
  if (loading) return <Splash />;
  if (!me) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (!me.onboardingDone && !allowOnboarding) return <Navigate to="/onboarding" replace />;
  return <>{children}</>;
}

/** Old addresses keep working: they land in the space that now owns them, query and hash included. */
function Redirect({ to, keepHash = true }: { to: string; keepHash?: boolean }) {
  const loc = useLocation();
  const view = new URLSearchParams(loc.search).get('view');
  const target = to === '/app/lumo' && view === 'progress' ? '/app/lumo/week' : to;
  return <Navigate to={`${target}${keepHash ? loc.hash : ''}`} replace />;
}

function PageSuspense({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="mx-auto max-w-5xl px-4 pt-10"><Loading /></div>}>{children}</Suspense>;
}

export default function App() {
  return (
    <I18nProvider>
      <SessionProvider>
        <ToastProvider>
          <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '') || undefined}>
            <Pageviews />
            <Suspense fallback={<Splash />}>
              {STATIC_PREVIEW ? (
                <Routes>
                  <Route path="/" element={<Landing />} />
                  <Route path="/confidentialite" element={<Legal doc="privacy" />} />
                  <Route path="/cgu" element={<Legal doc="terms" />} />
                  <Route path="/mentions-legales" element={<Legal doc="notice" />} />
                  <Route path="*" element={<PreviewGate />} />
                </Routes>
              ) : (
              <Routes>
                <Route path="/" element={<Landing />} />
                <Route path="/login" element={<Auth mode="login" />} />
                <Route path="/signup" element={<Auth mode="signup" />} />
                <Route path="/decouvrir" element={<Decouvrir />} />
                {/* Public legal pages: keep in step with PUBLIC_PAGES in server/spa.ts (known routes, sitemap). */}
                <Route path="/confidentialite" element={<Legal doc="privacy" />} />
                <Route path="/cgu" element={<Legal doc="terms" />} />
                <Route path="/mentions-legales" element={<Legal doc="notice" />} />
                <Route path="/onboarding" element={<RequireAuth allowOnboarding><Onboarding /></RequireAuth>} />
                <Route path="/app" element={<RequireAuth><AppShell /></RequireAuth>}>
                  <Route index element={<Navigate to="discover" replace />} />
                  {/* Four spaces: Découvrir · Candidatures · Lumo · Profil */}
                  <Route path="discover" element={<PageSuspense><Discover /></PageSuspense>} />
                  <Route path="apply" element={<PageSuspense><Apply /></PageSuspense>} />
                  <Route path="apply/:id" element={<PageSuspense><ApplicationDetail /></PageSuspense>} />
                  <Route path="lumo" element={<PageSuspense><Activity /></PageSuspense>} />
                  <Route path="lumo/:view" element={<PageSuspense><Activity /></PageSuspense>} />
                  <Route path="interviews/:id" element={<PageSuspense><Interview /></PageSuspense>} />
                  <Route path="profile" element={<PageSuspense><Profile /></PageSuspense>} />
                  <Route path="profile/settings" element={<PageSuspense><Settings /></PageSuspense>} />
                  <Route path="studio/:docId" element={<PageSuspense><ResumeStudio /></PageSuspense>} />
                  <Route path="admin" element={<PageSuspense><Admin /></PageSuspense>} />
                  {/* Old addresses → their new home */}
                  <Route path="activity" element={<Redirect to="/app/lumo" />} />
                  <Route path="progress" element={<Navigate to="/app/lumo/week" replace />} />
                  <Route path="inbox" element={<Navigate to="/app/lumo/replies" replace />} />
                  <Route path="settings" element={<Redirect to="/app/profile/settings" />} />
                  <Route path="*" element={<PageSuspense><NotFound inApp /></PageSuspense>} />
                </Route>
                <Route path="*" element={<NotFound />} />
              </Routes>
              )}
            </Suspense>
            <CookieNotice />
          </BrowserRouter>
        </ToastProvider>
      </SessionProvider>
    </I18nProvider>
  );
}
