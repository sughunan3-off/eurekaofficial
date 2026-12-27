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

export function Navbar({ activePage, onNavigate, onOpenLogin }: NavbarProps) {
  const { session, settings, settingsLoaded, logout } = useFestival();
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

  const shortBrand = settingsLoaded ? settings.festName.split(' ')[0] || 'Loading...' : 'Loading...';
  const hasCustomLogo = Boolean(
    settingsLoaded && settings.logoUrl && settings.logoUrl.trim().length > 0 && !logoFailed
  );

  return (
    <>
      <div className="no-print sticky top-0 z-50 px-3 sm:px-6 pt-3 pb-2 pointer-events-none">
        <motion.header
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-auto mx-auto flex max-w-[680px] flex-col rounded-2xl border border-slate-200/90 bg-white/95 px-4 sm:px-6 shadow-md shadow-slate-900/5 backdrop-blur-md"
        >
          {/* Top Row: Centered Logo & Fest Name + Right-Aligned Account / Mobile Menu */}
          <div className="relative flex min-h-14 items-center justify-center py-2.5">
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              transition={{ duration: 0.14 }}
              onClick={() => navigateAndClose('home')}
              className="flex items-center gap-2.5 text-center whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer"
            >
              {hasCustomLogo && (
                <img
                  src={settings.logoUrl}
                  alt={`${settings.festName} logo`}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="h-8 w-auto max-w-[44px] object-contain rounded-md shrink-0"
                />
              )}
              <span className="font-display text-xl sm:text-2xl font-extrabold tracking-tight uppercase text-black">
                {shortBrand}
              </span>
            </motion.button>

            {/* Right: Login / Account Menu Dropdown (Desktop) + Minimal Mobile Hamburger */}
            <div className="absolute right-0 flex items-center gap-2 shrink-0">
              <div ref={accountMenuRef} className="relative hidden md:block">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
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
                </motion.button>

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
                      {navItems.map((item, idx) => {
                        const isActive = activePage === item.id;
                        return (
                          <motion.button
                            key={item.id}
                            type="button"
                            role="menuitem"
                            initial={{ opacity: 0, x: 8 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ duration: 0.16, delay: idx * 0.03 }}
                            onClick={() => navigateAndClose(item.id)}
                            className={`flex w-full items-center px-5 py-3 text-left text-[15px] transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-[#E8F8EE] text-[#15803D] font-medium'
                                : 'text-[#475569] font-medium hover:bg-slate-50 hover:text-slate-900'
                            }`}
                          >
                            <span className="truncate">{item.label}</span>
                          </motion.button>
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
                <motion.button
                  key={item.id}
                  type="button"
                  whileTap={{ scale: 0.96 }}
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
                </motion.button>
              );
            })}
          </nav>
        </motion.header>
      </div>
    </>
  );
}
