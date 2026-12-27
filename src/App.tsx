import { useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { EyeOff, Lock } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from './context/ToastContext';
import { FestivalProvider, useFestival } from './context/FestivalContext';
import { ScienceCanvas } from './components/ScienceCanvas';
import { Navbar } from './components/Navbar';
import { LoginModal } from './components/LoginModal';
import { HomePage } from './components/HomePage';
import { PublicPortal } from './components/PublicPortal';
import { ResultsPortal } from './components/ResultsPortal';
import { SchedulesPage } from './components/SchedulesPage';
import { GallerySection } from './components/GallerySection';
import { AdminDashboard } from './components/AdminDashboard';
import { TeamLeaderDashboard } from './components/TeamLeaderDashboard';
import { MOTION_EASE, PageTransition, ScrollProgressBar, VIEWPORT_ONCE } from './components/MotionPrimitives';
import type { PageView } from './types/festival';

function PortalShell() {
  const { session, settings, settingsLoaded } = useFestival();
  const [activePage, setActivePage] = useState<PageView>('home');
  const [loginOpen, setLoginOpen] = useState(false);

  // Sync website tab title & browser icon (favicon) live with Admin settings
  useEffect(() => {
    const resolvedTitle = !settingsLoaded
      ? 'Loading...'
      : settings.siteTitle?.trim() || settings.festName?.trim() || 'Loading...';
    document.title = resolvedTitle;

    const ogTitle = document.querySelector<HTMLMetaElement>('meta[property="og:title"]');
    if (ogTitle) {
      ogTitle.content = resolvedTitle;
    }

    const resolvedIcon = settingsLoaded
      ? settings.siteIconUrl?.trim() || settings.logoUrl?.trim() || ''
      : '';
    const rels = ['icon', 'shortcut icon', 'apple-touch-icon'];
    if (resolvedIcon) {
      rels.forEach((rel) => {
        let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
        if (!link) {
          link = document.createElement('link');
          link.rel = rel;
          document.head.appendChild(link);
        }
        link.href = resolvedIcon;
      });
    } else {
      rels.forEach((rel) => {
        const link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
        if (link) link.remove();
      });
    }
  }, [settingsLoaded, settings.siteTitle, settings.festName, settings.siteIconUrl, settings.logoUrl]);

  const renderProtectedGate = (requiredRole: 'admin' | 'team_leader') => (
    <div className="relative z-10 mx-auto max-w-lg px-5 py-24 text-center">
      <div className="rounded-xl border border-slate-200 bg-white/95 p-8 shadow-sm backdrop-blur-md space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-cyan-200 bg-cyan-50 text-cyan-700">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Protected Portal Route</h1>
        <p className="text-sm text-slate-600">
          Sign in with your authorized Firebase (Google) account for{' '}
          {requiredRole === 'admin' ? 'Festival Administrator' : 'Team Leader'} access.
        </p>
        <button
          type="button"
          onClick={() => setLoginOpen(true)}
          className="inline-flex items-center justify-center rounded-lg bg-cyan-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-cyan-800 transition-colors cursor-pointer"
        >
          Open Sign In
        </button>
      </div>
    </div>
  );

  const isAdmin = session?.role === 'admin';
  const dashboardHidden = Boolean(settings.hidePublicDashboard) && !isAdmin;
  const resultsHidden = Boolean(settings.hidePublicResults) && !isAdmin;

  const renderPrivatePageNotice = (pageTitle: string, detail: string) => (
    <div className="relative z-10 mx-auto max-w-lg px-5 py-24 text-center">
      <div className="rounded-2xl border border-slate-200 bg-white/95 p-8 shadow-sm backdrop-blur-md space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700">
          <EyeOff className="h-5 w-5" />
        </div>
        <h1 className="font-display text-2xl font-bold text-slate-900">{pageTitle} Is Currently Private</h1>
        <p className="text-sm text-slate-600 leading-relaxed">{detail}</p>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => {
              setActivePage('home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center justify-center rounded-lg bg-[#DC1E1E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700 transition-colors cursor-pointer"
          >
            Back to Home
          </button>
          <button
            type="button"
            onClick={() => {
              setActivePage('schedules');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            View Schedules
          </button>
        </div>
      </div>
    </div>
  );

  const footerPages: PageView[] = [
    'home',
    'schedules',
    ...(!dashboardHidden ? (['dashboard'] as PageView[]) : []),
    ...(!resultsHidden ? (['results'] as PageView[]) : []),
    'gallery',
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900 relative overflow-x-clip">
      <ScrollProgressBar />
      <ScienceCanvas />

      <Navbar
        activePage={activePage}
        onNavigate={(page) => setActivePage(page)}
        onOpenLogin={() => setLoginOpen(true)}
      />

      <div className="flex-1">
        <AnimatePresence mode="wait" initial={false}>
          {activePage === 'home' && (
            <PageTransition key="home">
              <HomePage
                onNavigate={(page) => setActivePage(page)}
                onOpenLogin={() => setLoginOpen(true)}
              />
            </PageTransition>
          )}
          {activePage === 'dashboard' && (
            <PageTransition key="dashboard">
              {dashboardHidden ? (
                renderPrivatePageNotice(
                  'Live Dashboard',
                  'The festival administration has temporarily hidden the Live Dashboard from public view. Check back once standings are unveiled.'
                )
              ) : (
                <PublicPortal
                  mode="dashboard"
                  onNavigate={(page) => setActivePage(page)}
                  onOpenLogin={() => setLoginOpen(true)}
                />
              )}
            </PageTransition>
          )}
          {activePage === 'schedules' && (
            <PageTransition key="schedules">
              <SchedulesPage />
            </PageTransition>
          )}
          {activePage === 'results' && (
            <PageTransition key="results">
              {resultsHidden ? (
                renderPrivatePageNotice(
                  'Official Results',
                  'Results are currently held in review by the festival secretariat and are not yet public. Please check the Schedules or Gallery in the meantime.'
                )
              ) : (
                <ResultsPortal />
              )}
            </PageTransition>
          )}
          {activePage === 'gallery' && (
            <PageTransition key="gallery">
              <GallerySection />
            </PageTransition>
          )}
          {activePage === 'admin' && (
            <PageTransition key="admin">
              {session?.mode === 'firebase' && session.role === 'admin' ? (
                <AdminDashboard />
              ) : (
                renderProtectedGate('admin')
              )}
            </PageTransition>
          )}
          {activePage === 'team-leader' && (
            <PageTransition key="team-leader">
              {session?.mode === 'firebase' && session.role === 'team_leader' ? (
                <TeamLeaderDashboard />
              ) : (
                renderProtectedGate('team_leader')
              )}
            </PageTransition>
          )}
        </AnimatePresence>
      </div>

      {/* Minimal Institutional Footer */}
      <motion.footer
        initial={{ opacity: 0, y: 10 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={VIEWPORT_ONCE}
        transition={{ duration: 0.35, ease: MOTION_EASE }}
        className="no-print relative z-10 border-t border-slate-200 bg-white/90 backdrop-blur-md"
      >
        <div className="mx-auto max-w-[1380px] px-5 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2.5">
            {settingsLoaded && settings.logoUrl && (
              <img
                src={settings.logoUrl}
                alt={`${settings.festName} logo`}
                referrerPolicy="no-referrer"
                className="h-6 w-auto max-w-[80px] object-contain"
              />
            )}
            <span className="font-display font-semibold text-slate-900">
              {settingsLoaded ? settings.festName : 'Loading...'}
            </span>
            <span className="text-slate-300">·</span>
            <span>{settingsLoaded ? settings.venue : 'Loading...'}</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            {footerPages.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setActivePage(p);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="capitalize hover:text-slate-900 transition-colors cursor-pointer"
              >
                {p === 'dashboard' ? 'Live Dashboard' : p}
              </button>
            ))}
          </div>
        </div>
      </motion.footer>

      <LoginModal
        open={loginOpen}
        onClose={() => setLoginOpen(false)}
        onAuthenticated={(targetPage) => setActivePage(targetPage)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <ToastProvider>
          <FestivalProvider>
            <PortalShell />
          </FestivalProvider>
        </ToastProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
