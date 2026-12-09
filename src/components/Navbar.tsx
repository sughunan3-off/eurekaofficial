import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Calendar,
  Camera,
  ChevronDown,
  ChevronRight,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  ShieldCheck,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useFestival } from '../context/FestivalContext';
import type { PageView } from '../types/festival';

interface NavbarProps {
  activePage: PageView;
  onNavigate: (page: PageView) => void;
  onOpenLogin: () => void;
}

function DefaultFestMark() {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="h-7 w-7 shrink-0"
    >
      <path d="M4 5C4 3.895 4.895 3 6 3H14C17.314 3 20 5.686 20 9V11H6C4.895 11 4 10.105 4 9V5Z" fill="#EF4444" />
      <rect x="4" y="13" width="10" height="8" rx="1.5" fill="#FACC15" />
      <path d="M16 13H26C27.105 13 28 13.895 28 15V19C28 20.105 27.105 21 26 21H16V13Z" fill="#2563EB" />
      <path d="M4 23H11V29H8C5.791 29 4 27.209 4 25V23Z" fill="#1D4ED8" />
      <path d="M13 23H28V25C28 27.209 26.209 29 24 29H13V23Z" fill="#EF4444" />
    </svg>
  );
}

export function Navbar({ activePage, onNavigate, onOpenLogin }: NavbarProps) {
  const { session, settings, logout } = useFestival();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setLogoFailed(false);
  }, [settings.logoUrl]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
        setAccountMenuOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  useEffect(() => {
    if (!session) setAccountMenuOpen(false);
  }, [session]);

  const navigateAndClose = (page: PageView) => {
    onNavigate(page);
    setDrawerOpen(false);
    setAccountMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isAdmin = session?.role === 'admin';

  const navItems: { id: PageView; label: string; summary: string; icon: typeof Home; hiddenFromPublic?: boolean }[] = [
    { id: 'home', label: 'Home', summary: 'Overview, countdown, and festival highlights', icon: Home },
    { id: 'schedules', label: 'Schedules', summary: 'Chronological day-wise programme timings & venues', icon: Calendar },
    ...(!settings.hidePublicDashboard || isAdmin
      ? [
          {
            id: 'dashboard' as PageView,
            label: settings.hidePublicDashboard ? 'Dashboard (Private)' : 'Dashboard',
            summary: 'Live team standings and individual champions',
            icon: LayoutDashboard,
            hiddenFromPublic: Boolean(settings.hidePublicDashboard),
          },
        ]
      : []),
    ...(!settings.hidePublicResults || isAdmin
      ? [
          {
            id: 'results' as PageView,
            label: settings.hidePublicResults ? 'Results (Private)' : 'Results',
            summary: 'Leaderboard, section toppers, programmes, and profiles',
            icon: Trophy,
            hiddenFromPublic: Boolean(settings.hidePublicResults),
          },
        ]
      : []),
    { id: 'gallery', label: 'Gallery', summary: 'Stage photography, exhibitions, and lightbox archive', icon: Camera },
  ];

  const handlePrimaryAction = () => {
    if (!session) {
      onOpenLogin();
      return;
    }
    setAccountMenuOpen((prev) => !prev);
  };

  const handleLogout = async () => {
    setAccountMenuOpen(false);
    setDrawerOpen(false);
    await logout();
    onNavigate('home');
  };

  const shortBrand = settings.festName.split(' ')[0] || 'Kalakkam';
  const hasCustomLogo = Boolean(settings.logoUrl && settings.logoUrl.trim().length > 0 && !logoFailed);

  return (
    <>
      <div className="no-print sticky top-0 z-50 px-3 sm:px-6 pt-3 pb-2 pointer-events-none">
        <header className="pointer-events-auto mx-auto flex h-16 max-w-[1060px] items-center justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white/95 px-4 sm:px-6 shadow-md shadow-slate-900/5 backdrop-blur-md">
          {/* Left: Fest Logo Image (Custom or Default Emblem) + Unchanged Brand Name Text */}
          <button
            type="button"
            onClick={() => navigateAndClose('home')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 cursor-pointer"
          >
            {hasCustomLogo ? (
              <img
                src={settings.logoUrl}
                alt={`${settings.festName} logo`}
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="h-8 w-auto max-w-[44px] object-contain rounded-md shrink-0"
              />
            ) : (
              <DefaultFestMark />
            )}
            <span className="font-display text-xl font-extrabold tracking-tight uppercase bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 bg-clip-text text-transparent">
              {shortBrand}
            </span>
          </button>

          {/* Center: Floating Inline Pill Navigation (Desktop) */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateAndClose(item.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#DC1E1E] text-white font-semibold shadow-sm shadow-red-600/25'
                      : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right: Login / Account Menu Dropdown + Mobile Menu Toggle */}
          <div className="flex items-center gap-2 shrink-0">
            <div ref={accountMenuRef} className="relative">
              <button
                type="button"
                onClick={handlePrimaryAction}
                aria-expanded={session ? accountMenuOpen : undefined}
                aria-haspopup={session ? 'menu' : undefined}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activePage === 'admin' || activePage === 'team-leader'
                    ? 'bg-[#DC1E1E] text-white shadow-sm'
                    : 'border border-slate-200 bg-slate-50 text-slate-800 hover:border-red-300 hover:bg-red-50/60 hover:text-red-700'
                }`}
              >
                {session ? (
                  session.role === 'admin' ? (
                    <>
                      <ShieldCheck className="h-4 w-4" />
                      <span>Admin</span>
                      <ChevronDown className={`h-3.5 w-3.5 transition-transform ${accountMenuOpen ? 'rotate-180' : ''}`} />
                    </>
                  ) : session.role === 'team_leader' ? (
                    <>
                      <Users className="h-4 w-4" />
                      <span>Team Portal</span>
                      <ChevronDown className={`h-3.5 w-3.5 transition-transform ${accountMenuOpen ? 'rotate-180' : ''}`} />
                    </>
                  ) : (
                    <>
                      <LogIn className="h-4 w-4" />
                      <span>Account</span>
                      <ChevronDown className={`h-3.5 w-3.5 transition-transform ${accountMenuOpen ? 'rotate-180' : ''}`} />
                    </>
                  )
                ) : (
                  <>
                    <LogIn className="h-4 w-4" />
                    <span>Login</span>
                  </>
                )}
              </button>

              <AnimatePresence>
                {session && accountMenuOpen && (
                  <motion.div
                    role="menu"
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 mt-2 w-56 origin-top-right rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/10 z-50"
                  >
                    <div className="px-3 py-2 border-b border-slate-100">
                      <p className="text-xs font-semibold text-slate-900 truncate">{session.displayName}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {session.email || (session.role === 'admin' ? 'Festival Administrator' : session.teamName)}
                      </p>
                    </div>

                    <div className="py-1 space-y-0.5">
                      {session.role === 'admin' && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => navigateAndClose('admin')}
                          className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors cursor-pointer ${
                            activePage === 'admin'
                              ? 'bg-red-50 text-red-700'
                              : 'text-slate-700 hover:bg-slate-50 hover:text-slate-950'
                          }`}
                        >
                          <ShieldCheck className="h-4 w-4 text-red-600 shrink-0" />
                          <span>Admin Console</span>
                        </button>
                      )}
                      {session.role === 'team_leader' && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => navigateAndClose('team-leader')}
                          className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors cursor-pointer ${
                            activePage === 'team-leader'
                              ? 'bg-red-50 text-red-700'
                              : 'text-slate-700 hover:bg-slate-50 hover:text-slate-950'
                          }`}
                        >
                          <Users className="h-4 w-4 text-red-600 shrink-0" />
                          <span>Team Portal</span>
                        </button>
                      )}
                      {session.role === 'viewer' && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            onOpenLogin();
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-950 transition-colors cursor-pointer"
                        >
                          <LogIn className="h-4 w-4 text-slate-500 shrink-0" />
                          <span>Switch Role</span>
                        </button>
                      )}

                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        <LogOut className="h-4 w-4 text-rose-600 shrink-0" />
                        <span>Logout</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <button
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              aria-expanded={drawerOpen}
              aria-label={drawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="md:hidden inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:border-red-300 hover:text-slate-950 transition-colors cursor-pointer"
            >
              {drawerOpen ? <X className="h-4.5 w-4.5" /> : <Menu className="h-4.5 w-4.5" />}
            </button>
          </div>
        </header>
      </div>

      {/* Animated Mobile Navigation Drawer Overlay */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="no-print fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          >
            <motion.aside
              initial={{ x: '100%', scale: 0.98 }}
              animate={{ x: 0, scale: 1 }}
              exit={{ x: '100%', scale: 0.98 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              aria-label="Mobile navigation drawer"
              className="ml-auto flex h-full w-full max-w-sm flex-col border-l border-slate-200 bg-white p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div className="flex items-center gap-2.5 min-w-0">
                  {hasCustomLogo ? (
                    <img
                      src={settings.logoUrl}
                      alt={`${settings.festName} logo`}
                      referrerPolicy="no-referrer"
                      onError={() => setLogoFailed(true)}
                      className="h-8 w-auto max-w-[100px] object-contain"
                    />
                  ) : (
                    <DefaultFestMark />
                  )}
                  <div className="min-w-0">
                    <p className="font-display text-base font-bold text-slate-900 truncate">{settings.festName}</p>
                    <p className="text-xs text-slate-500 truncate">{settings.dates}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close navigation drawer"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              <nav className="mt-5 flex-1 space-y-1.5 overflow-y-auto">
                {navItems.map((item, idx) => {
                  const Icon = item.icon;
                  const isActive = activePage === item.id;
                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      initial={{ opacity: 0, x: 14 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.04, duration: 0.2 }}
                      onClick={() => navigateAndClose(item.id)}
                      className={`group flex w-full items-center justify-between rounded-xl px-4 py-3 text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#DC1E1E] text-white shadow-sm'
                          : 'text-slate-700 hover:bg-slate-50 hover:text-slate-950'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <Icon
                          className={`mt-0.5 h-5 w-5 shrink-0 ${
                            isActive ? 'text-white' : 'text-slate-400 group-hover:text-red-600'
                          }`}
                        />
                        <div>
                          <div className="font-display text-sm font-semibold leading-tight">{item.label}</div>
                          <div className={`mt-0.5 text-xs ${isActive ? 'text-red-100' : 'text-slate-500'}`}>
                            {item.summary}
                          </div>
                        </div>
                      </div>
                      <ChevronRight
                        className={`h-4 w-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`}
                      />
                    </motion.button>
                  );
                })}

                <div className="my-4 border-t border-slate-200 pt-4">
                  {session ? (
                    <div className="space-y-2">
                      <div className="px-3 py-1.5 text-xs text-slate-500">
                        Signed in as <span className="font-semibold text-slate-900">{session.displayName}</span>
                      </div>
                      {session.role === 'admin' && (
                        <button
                          type="button"
                          onClick={() => navigateAndClose('admin')}
                          className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-semibold text-slate-800 hover:border-red-300 cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5">
                            <ShieldCheck className="h-4.5 w-4.5 text-red-600" />
                            Admin Console
                          </span>
                          <ChevronRight className="h-4 w-4 text-slate-400" />
                        </button>
                      )}
                      {session.role === 'team_leader' && (
                        <button
                          type="button"
                          onClick={() => navigateAndClose('team-leader')}
                          className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-semibold text-slate-800 hover:border-red-300 cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5">
                            <Users className="h-4.5 w-4.5 text-red-600" />
                            Team Portal
                          </span>
                          <ChevronRight className="h-4 w-4 text-slate-400" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        onOpenLogin();
                      }}
                      className="flex w-full items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-left text-sm font-semibold text-red-800 hover:bg-red-100/70 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <LogIn className="h-4.5 w-4.5 text-red-600" />
                        Admin &amp; Team Leader Login
                      </span>
                      <ChevronRight className="h-4 w-4 text-red-600" />
                    </button>
                  )}
                </div>
              </nav>

              {session && (
                <div className="border-t border-slate-200 pt-4">
                  <button
                    type="button"
                    onClick={async () => {
                      await logout();
                      setDrawerOpen(false);
                      onNavigate('home');
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-700 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                </div>
              )}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
