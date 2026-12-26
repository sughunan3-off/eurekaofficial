import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, Menu, X } from 'lucide-react';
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
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);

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
      const target = e.target as Node;
      if (accountMenuRef.current && !accountMenuRef.current.contains(target)) {
        setAccountMenuOpen(false);
      }
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(target)) {
        setDrawerOpen(false);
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

  const navItems: { id: PageView; label: string; summary: string; hiddenFromPublic?: boolean }[] = [
    { id: 'home', label: 'Home', summary: 'Overview, countdown, and festival highlights' },
    { id: 'schedules', label: 'Schedules', summary: 'Chronological day-wise programme timings & venues' },
    ...(!settings.hidePublicDashboard || isAdmin
      ? [
          {
            id: 'dashboard' as PageView,
            label: settings.hidePublicDashboard ? 'Dashboard (Private)' : 'Dashboard',
            summary: 'Live team standings and individual champions',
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
            hiddenFromPublic: Boolean(settings.hidePublicResults),
          },
        ]
      : []),
    { id: 'gallery', label: 'Gallery', summary: 'Stage photography, exhibitions, and lightbox archive' },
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
        <header className="pointer-events-auto mx-auto flex max-w-[680px] flex-col rounded-2xl border border-slate-200/90 bg-white/95 px-4 sm:px-6 shadow-md shadow-slate-900/5 backdrop-blur-md">
          {/* Top Row: Centered Logo & Fest Name + Right-Aligned Account / Mobile Menu */}
          <div className="relative flex min-h-14 items-center justify-center py-2.5">
            <button
              type="button"
              onClick={() => navigateAndClose('home')}
              className="flex items-center gap-2.5 text-center whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer"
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
              <span className="font-display text-xl sm:text-2xl font-extrabold tracking-tight uppercase text-black">
                {shortBrand}
              </span>
            </button>

            {/* Right: Login / Account Menu Dropdown (Desktop) + Minimal Mobile Hamburger */}
            <div className="absolute right-0 flex items-center gap-2 shrink-0">
              <div ref={accountMenuRef} className="relative hidden md:block">
                <button
                  type="button"
                  onClick={handlePrimaryAction}
                  aria-expanded={session ? accountMenuOpen : undefined}
                  aria-haspopup={session ? 'menu' : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activePage === 'admin' || activePage === 'team-leader'
                      ? 'bg-[#E8F8EE] text-[#15803D]'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-[#E8F8EE]/80 hover:border-emerald-200 hover:text-[#15803D]'
                  }`}
                >
                {session ? (
                  session.role === 'admin' ? (
                    <>
                      <span>Admin</span>
                      <ChevronDown className={`h-3.5 w-3.5 transition-transform ${accountMenuOpen ? 'rotate-180' : ''}`} />
                    </>
                  ) : session.role === 'team_leader' ? (
                    <>
                      <span>Team Portal</span>
                      <ChevronDown className={`h-3.5 w-3.5 transition-transform ${accountMenuOpen ? 'rotate-180' : ''}`} />
                    </>
                  ) : (
                    <>
                      <span>Account</span>
                      <ChevronDown className={`h-3.5 w-3.5 transition-transform ${accountMenuOpen ? 'rotate-180' : ''}`} />
                    </>
                  )
                ) : (
                  <span>Login</span>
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
                          className={`flex w-full items-center rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors cursor-pointer ${
                            activePage === 'admin'
                              ? 'bg-[#E8F8EE] text-[#15803D]'
                              : 'text-slate-700 hover:bg-slate-50 hover:text-slate-950'
                          }`}
                        >
                          <span>Admin Console</span>
                        </button>
                      )}
                      {session.role === 'team_leader' && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => navigateAndClose('team-leader')}
                          className={`flex w-full items-center rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors cursor-pointer ${
                            activePage === 'team-leader'
                              ? 'bg-[#E8F8EE] text-[#15803D]'
                              : 'text-slate-700 hover:bg-slate-50 hover:text-slate-950'
                          }`}
                        >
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
                          className="flex w-full items-center rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-950 transition-colors cursor-pointer"
                        >
                          <span>Switch Role</span>
                        </button>
                      )}

                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className="flex w-full items-center rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        <span>Logout</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div ref={mobileMenuRef} className="relative md:hidden">
              <button
                type="button"
                onClick={() => setDrawerOpen((prev) => !prev)}
                aria-expanded={drawerOpen}
                aria-haspopup="menu"
                aria-label={drawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100/80 hover:text-slate-900 transition-colors cursor-pointer"
              >
                {drawerOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>

              <AnimatePresence>
                {drawerOpen && (
                  <motion.nav
                    role="menu"
                    aria-label="Mobile navigation menu"
                    initial={{ opacity: 0, y: 6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute -right-2 top-full mt-3 w-52 origin-top-right rounded-2xl border border-emerald-100 bg-white py-2 shadow-xl shadow-slate-900/10 z-50"
                  >
                    <div className="flex flex-col">
                      {navItems.map((item) => {
                        const isActive = activePage === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="menuitem"
                            onClick={() => navigateAndClose(item.id)}
                            className={`flex w-full items-center px-5 py-3 text-left text-[15px] transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-[#E8F8EE] text-[#15803D] font-medium'
                                : 'text-[#475569] font-medium hover:bg-slate-50 hover:text-slate-900'
                            }`}
                          >
                            <span className="truncate">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="my-1.5 border-t border-slate-100" />

                    <div className="flex flex-col">
                      {session ? (
                        <>
                          {session.role === 'admin' && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => navigateAndClose('admin')}
                              className={`flex w-full items-center px-5 py-2.5 text-left text-[15px] transition-colors cursor-pointer ${
                                activePage === 'admin'
                                  ? 'bg-[#E8F8EE] text-[#15803D] font-semibold'
                                  : 'text-slate-600 font-medium hover:bg-slate-50 hover:text-slate-900'
                              }`}
                            >
                              <span>Admin Console</span>
                            </button>
                          )}
                          {session.role === 'team_leader' && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => navigateAndClose('team-leader')}
                              className={`flex w-full items-center px-5 py-2.5 text-left text-[15px] transition-colors cursor-pointer ${
                                activePage === 'team-leader'
                                  ? 'bg-[#E8F8EE] text-[#15803D] font-semibold'
                                  : 'text-slate-600 font-medium hover:bg-slate-50 hover:text-slate-900'
                              }`}
                            >
                              <span>Team Portal</span>
                            </button>
                          )}
                          <button
                            type="button"
                            role="menuitem"
                            onClick={handleLogout}
                            className="flex w-full items-center px-5 py-2.5 text-left text-[15px] font-medium text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          >
                            <span>Sign Out</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setDrawerOpen(false);
                            onOpenLogin();
                          }}
                          className="flex w-full items-center px-5 py-2.5 text-left text-[15px] font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
                        >
                          <span>Login</span>
                        </button>
                      )}
                    </div>
                  </motion.nav>
                )}
              </AnimatePresence>
              </div>
            </div>
          </div>

          {/* Bottom Row: Centered Text-Only Soft-Pill Navigation (Desktop) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center justify-center gap-1.5 border-t border-slate-100 py-2"
          >
            {navItems.map((item) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateAndClose(item.id)}
                  className={`relative inline-flex items-center rounded-full px-4 py-1.5 text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'text-[#15803D] font-medium'
                      : 'text-[#475569] font-medium hover:bg-slate-100/70 hover:text-slate-900'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="navbar-active-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-full bg-[#E8F8EE]"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </header>
      </div>
    </>
  );
}
