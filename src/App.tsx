import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { I18nProvider } from '@/i18n';
import { SessionProvider, useSession } from '@/lib/session';
import { ToastProvider, Loading } from '@/components/ui';
import { AppShell } from '@/components/AppShell';
import { AgentMark } from '@/components/Agent';

const Landing = lazy(() => import('@/pages/Landing'));
const PreviewGate = lazy(() => import('@/pages/PreviewGate'));
/** GitHub Pages build: landing only, everything that needs the server explains how to launch it. */
const STATIC_PREVIEW = import.meta.env.VITE_STATIC_PREVIEW === 'true';
const Auth = lazy(() => import('@/pages/Auth'));
const Onboarding = lazy(() => import('@/pages/Onboarding'));
const Discover = lazy(() => import('@/pages/Discover'));
const Apply = lazy(() => import('@/pages/Apply'));
const ApplicationDetail = lazy(() => import('@/pages/ApplicationDetail'));
const ResumeStudio = lazy(() => import('@/pages/ResumeStudio'));
const Activity = lazy(() => import('@/pages/Activity'));
const Inbox = lazy(() => import('@/pages/Inbox'));
const Interview = lazy(() => import('@/pages/Interview'));
const Profile = lazy(() => import('@/pages/Profile'));
const Settings = lazy(() => import('@/pages/Settings'));
const Admin = lazy(() => import('@/pages/Admin'));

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

function PageSuspense({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="mx-auto max-w-5xl px-4 pt-10"><Loading /></div>}>{children}</Suspense>;
}

export default function App() {
  return (
    <I18nProvider>
      <SessionProvider>
        <ToastProvider>
          <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '') || undefined}>
            <Suspense fallback={<Splash />}>
              {STATIC_PREVIEW ? (
                <Routes>
                  <Route path="/" element={<Landing />} />
                  <Route path="*" element={<PreviewGate />} />
                </Routes>
              ) : (
              <Routes>
                <Route path="/" element={<Landing />} />
                <Route path="/login" element={<Auth mode="login" />} />
                <Route path="/signup" element={<Auth mode="signup" />} />
                <Route path="/onboarding" element={<RequireAuth allowOnboarding><Onboarding /></RequireAuth>} />
                <Route path="/app" element={<RequireAuth><AppShell /></RequireAuth>}>
                  <Route index element={<Navigate to="discover" replace />} />
                  <Route path="discover" element={<PageSuspense><Discover /></PageSuspense>} />
                  <Route path="apply" element={<PageSuspense><Apply /></PageSuspense>} />
                  <Route path="apply/:id" element={<PageSuspense><ApplicationDetail /></PageSuspense>} />
                  <Route path="studio/:docId" element={<PageSuspense><ResumeStudio /></PageSuspense>} />
                  <Route path="activity" element={<PageSuspense><Activity /></PageSuspense>} />
                  {/* Progress now lives inside Activité (4-space navigation). Old links keep working. */}
                  <Route path="progress" element={<Navigate to="/app/activity?view=progress" replace />} />
                  <Route path="inbox" element={<PageSuspense><Inbox /></PageSuspense>} />
                  <Route path="interviews/:id" element={<PageSuspense><Interview /></PageSuspense>} />
                  <Route path="profile" element={<PageSuspense><Profile /></PageSuspense>} />
                  <Route path="settings" element={<PageSuspense><Settings /></PageSuspense>} />
                  <Route path="admin" element={<PageSuspense><Admin /></PageSuspense>} />
                </Route>
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
              )}
            </Suspense>
          </BrowserRouter>
        </ToastProvider>
      </SessionProvider>
    </I18nProvider>
  );
}
