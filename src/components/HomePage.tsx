import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useScroll, useSpring, useTransform } from 'motion/react';
import {
  ArrowRight,
  Atom,
  BookOpen,
  Calendar,
  Compass,
  Image as ImageIcon,
  Layers,
  MapPin,
  Mic2,
  Palette,
  Trophy,
  Users,
} from 'lucide-react';
import { useFestival } from '../context/FestivalContext';
import type { PageView } from '../types/festival';

interface HomePageProps {
  onNavigate: (page: PageView) => void;
  onOpenLogin: () => void;
}

interface CountdownParts {
  days: string;
  hours: string;
  minutes: string;
  seconds: string;
  isLive: boolean;
}

function getCountdown(targetIso: string): CountdownParts {
  const target = new Date(targetIso).getTime();
  const now = Date.now();
  const diff = target - now;
  if (Number.isNaN(target) || diff <= 0) {
    return { days: '00', hours: '00', minutes: '00', seconds: '00', isLive: true };
  }
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return {
    days: String(days).padStart(2, '0'),
    hours: String(hours).padStart(2, '0'),
    minutes: String(minutes).padStart(2, '0'),
    seconds: String(seconds).padStart(2, '0'),
    isLive: false,
  };
}

function formatTargetDate(iso?: string): string {
  if (!iso) return 'Opening Day';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Opening Day';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface CategoryTheme {
  surface: string;
  border: string;
  accentBar: string;
  iconBg: string;
  iconColor: string;
  kickerColor: string;
  icon: typeof Atom;
}

const CATEGORY_THEMES: CategoryTheme[] = [
  {
    surface: 'bg-cyan-50',
    border: 'border-cyan-200 hover:border-cyan-400',
    accentBar: 'bg-cyan-600',
    iconBg: 'bg-cyan-600 text-white',
    iconColor: 'text-cyan-700',
    kickerColor: 'text-cyan-700',
    icon: Atom,
  },
  {
    surface: 'bg-rose-50',
    border: 'border-rose-200 hover:border-rose-400',
    accentBar: 'bg-rose-600',
    iconBg: 'bg-rose-600 text-white',
    iconColor: 'text-rose-700',
    kickerColor: 'text-rose-700',
    icon: Palette,
  },
  {
    surface: 'bg-amber-50',
    border: 'border-amber-200 hover:border-amber-400',
    accentBar: 'bg-amber-500',
    iconBg: 'bg-amber-600 text-white',
    iconColor: 'text-amber-700',
    kickerColor: 'text-amber-700',
    icon: BookOpen,
  },
  {
    surface: 'bg-indigo-50',
    border: 'border-indigo-200 hover:border-indigo-400',
    accentBar: 'bg-indigo-600',
    iconBg: 'bg-indigo-600 text-white',
    iconColor: 'text-indigo-700',
    kickerColor: 'text-indigo-700',
    icon: Mic2,
  },
  {
    surface: 'bg-emerald-50',
    border: 'border-emerald-200 hover:border-emerald-400',
    accentBar: 'bg-emerald-600',
    iconBg: 'bg-emerald-600 text-white',
    iconColor: 'text-emerald-700',
    kickerColor: 'text-emerald-700',
    icon: Compass,
  },
];

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function HomePage({ onNavigate, onOpenLogin }: HomePageProps) {
  const { session, settings, teams, candidates, programs, gallery } = useFestival();
  const isAdmin = session?.role === 'admin';
  const showDashboard = !settings.hidePublicDashboard || isAdmin;
  const showResults = !settings.hidePublicResults || isAdmin;
  const [countdown, setCountdown] = useState<CountdownParts>(() => getCountdown(settings.eventStartIso));
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Scroll progress across the entire page
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 160,
    damping: 26,
    restDelta: 0.001,
  });

  // Section-scoped scroll parallax refs
  const heroRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroContentY = useTransform(heroScroll, [0, 1], [0, 24]);

  const ribbonRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress: ribbonScroll } = useScroll({
    target: ribbonRef,
    offset: ['start end', 'end start'],
  });
  const ribbonShiftLeft = useTransform(ribbonScroll, [0, 1], ['2%', '-14%']);
  const ribbonShiftRight = useTransform(ribbonScroll, [0, 1], ['-10%', '6%']);

  const gallerySectionRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress: galleryScroll } = useScroll({
    target: gallerySectionRef,
    offset: ['start end', 'end start'],
  });
  const colShiftUp = useTransform(galleryScroll, [0, 1], [28, -28]);
  const colShiftDown = useTransform(galleryScroll, [0, 1], [-22, 24]);

  useEffect(() => {
    setCountdown(getCountdown(settings.eventStartIso));
    const timer = window.setInterval(() => {
      setCountdown(getCountdown(settings.eventStartIso));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [settings.eventStartIso]);

  const categoryCards = useMemo(() => {
    return settings.categories.map((cat, index) => {
      const catPrograms = programs.filter((p) => p.category === cat);
      const individualCount = catPrograms.filter((p) => p.itemType === 'Individual').length;
      const groupCount = catPrograms.filter((p) => p.itemType === 'Group').length;
      return {
        name: cat,
        index,
        totalPrograms: catPrograms.length,
        individualCount,
        groupCount,
        samplePrograms: catPrograms.slice(0, 3),
        theme: CATEGORY_THEMES[index % CATEGORY_THEMES.length],
      };
    });
  }, [settings.categories, programs]);

  const featuredGallery = useMemo(() => {
    const approved = gallery.filter((g) => g.status === 'approved');
    return approved.slice(0, 4);
  }, [gallery]);

  const stageVenues = useMemo(() => {
    const unique = new Set(programs.map((p) => p.stage).filter(Boolean));
    return Array.from(unique);
  }, [programs]);

  const ribbonTerms = useMemo(() => {
    const items = [
      ...settings.categories,
      ...teams.map((t) => t.name),
      ...stageVenues.slice(0, 4),
    ];
    return items.length > 0 ? items : ['Science', 'Arts', 'Literary', 'Stage', 'Off-Stage'];
  }, [settings.categories, teams, stageVenues]);

  const go = (page: PageView) => {
    onNavigate(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="relative z-10 overflow-x-clip">
      {/* Top Scroll Progress Solid Accent Bar */}
      <motion.div
        aria-hidden="true"
        style={{ scaleX: smoothProgress, transformOrigin: '0% 50%' }}
        className="fixed top-0 left-0 right-0 z-[60] h-[3px] bg-[#DC1E1E] pointer-events-none"
      />

      <div className="mx-auto max-w-[1380px] px-5 sm:px-8 pb-24">
        {/* 1. CLEAN SOLID HERO SECTION */}
        <section ref={heroRef} className="pt-8 pb-12 sm:pt-12 sm:pb-16">
          <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {/* Solid Top Accent Rule */}
            <div
              aria-hidden="true"
              className="h-1.5 w-full bg-[#DC1E1E]"
            />

            <motion.div
              style={{ y: heroContentY }}
              className="relative z-10 p-7 sm:p-11 lg:p-14"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                {/* Hero Editorial Copy */}
                <div className="lg:col-span-7 space-y-6">
                  {settings.logoUrl && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
                    >
                      <img
                        src={settings.logoUrl}
                        alt={`${settings.festName} emblem`}
                        referrerPolicy="no-referrer"
                        className="h-12 sm:h-14 w-auto max-w-[200px] object-contain"
                      />
                    </motion.div>
                  )}
                  <motion.div
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
                    className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm font-medium text-slate-600"
                  >
                    <span className="inline-flex items-center gap-1.5 font-semibold text-cyan-700">
                      <Calendar className="h-4 w-4 text-cyan-600" />
                      {settings.dates}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="inline-flex items-center gap-1.5 font-medium text-rose-700">
                      <MapPin className="h-4 w-4 text-rose-600" />
                      {settings.venue}
                    </span>
                  </motion.div>

                  <motion.h1
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.55, delay: 0.08, ease: EASE_OUT_EXPO }}
                    className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-slate-900 leading-[1.05] [text-wrap:balance]"
                  >
                    {settings.festName}
                  </motion.h1>

                  {settings.festivalTheme?.trim() && (
                    <motion.div
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.5, delay: 0.12, ease: EASE_OUT_EXPO }}
                      className="border-l-2 border-[#DC1E1E] pl-3.5"
                    >
                      <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#DC1E1E]">
                        Festival Theme
                      </span>
                      <p className="mt-0.5 font-display text-lg sm:text-xl font-semibold text-slate-800 leading-snug">
                        {settings.festivalTheme.trim()}
                      </p>
                    </motion.div>
                  )}

                  <motion.p
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.55, delay: 0.16, ease: EASE_OUT_EXPO }}
                    className="max-w-2xl text-base sm:text-lg text-slate-600 leading-relaxed"
                  >
                    {settings.tagline}
                  </motion.p>

                  {/* Primary Action Row */}
                  <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.55, delay: 0.24, ease: EASE_OUT_EXPO }}
                    className="flex flex-wrap items-center gap-3 pt-2"
                  >
                    {showDashboard ? (
                      <motion.button
                        type="button"
                        whileHover={{ y: -2, scale: 1.015 }}
                        whileTap={{ scale: 0.98 }}
                        transition={{ duration: 0.16 }}
                        onClick={() => go('dashboard')}
                        className="inline-flex items-center gap-2 rounded-xl bg-[#DC1E1E] px-6 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-[#B91C1C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>Open Live Dashboard</span>
                        <ArrowRight className="h-4 w-4" />
                      </motion.button>
                    ) : (
                      <motion.button
                        type="button"
                        whileHover={{ y: -2, scale: 1.015 }}
                        whileTap={{ scale: 0.98 }}
                        transition={{ duration: 0.16 }}
                        onClick={() => go('schedules')}
                        className="inline-flex items-center gap-2 rounded-xl bg-[#DC1E1E] px-6 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-[#B91C1C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Calendar className="h-4 w-4" />
                        <span>View Programme Schedule</span>
                        <ArrowRight className="h-4 w-4" />
                      </motion.button>
                    )}

                    {showResults && (
                      <motion.button
                        type="button"
                        whileHover={{ y: -2 }}
                        whileTap={{ scale: 0.98 }}
                        transition={{ duration: 0.16 }}
                        onClick={() => go('results')}
                        className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50/80 px-5 py-3.5 text-sm font-semibold text-rose-800 hover:bg-rose-100 hover:border-rose-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Trophy className="h-4 w-4 text-rose-600" />
                        <span>Browse Results</span>
                      </motion.button>
                    )}

                    <motion.button
                      type="button"
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.98 }}
                      transition={{ duration: 0.16 }}
                      onClick={onOpenLogin}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white/90 px-5 py-3.5 text-sm font-semibold text-slate-800 hover:border-cyan-500 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Users className="h-4 w-4 text-indigo-600" />
                      <span>Team Login</span>
                    </motion.button>
                  </motion.div>
                </div>

                {/* Right Colorful Live Countdown Panel */}
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.2, ease: EASE_OUT_EXPO }}
                  className="lg:col-span-5"
                >
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 sm:p-7 shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-indigo-700">
                        {countdown.isLive ? 'Festival Proceedings Active' : 'Countdown to Opening Ceremony'}
                      </p>
                      <span className="text-xs font-medium text-slate-500">
                        {settings.sections.join(' · ')}
                      </span>
                    </div>

                    <div className="mt-5 grid grid-cols-4 gap-2.5 sm:gap-3">
                      {[
                        {
                          label: 'Days',
                          value: countdown.days,
                          box: 'border-cyan-200 bg-cyan-50',
                          num: 'text-cyan-800',
                          lbl: 'text-cyan-700',
                        },
                        {
                          label: 'Hours',
                          value: countdown.hours,
                          box: 'border-indigo-200 bg-indigo-50',
                          num: 'text-indigo-800',
                          lbl: 'text-indigo-700',
                        },
                        {
                          label: 'Minutes',
                          value: countdown.minutes,
                          box: 'border-rose-200 bg-rose-50',
                          num: 'text-rose-800',
                          lbl: 'text-rose-700',
                        },
                        {
                          label: 'Seconds',
                          value: countdown.seconds,
                          box: 'border-amber-200 bg-amber-50',
                          num: 'text-amber-800',
                          lbl: 'text-amber-700',
                        },
                      ].map((unit) => (
                        <div
                          key={unit.label}
                          className={`rounded-xl border px-2 py-3.5 text-center shadow-2xs ${unit.box}`}
                        >
                          <motion.div
                            key={`${unit.label}-${unit.value}`}
                            initial={{ opacity: 0.65, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.2 }}
                            className={`font-mono-num text-2xl sm:text-3xl font-bold ${unit.num}`}
                          >
                            {unit.value}
                          </motion.div>
                          <div className={`mt-1 text-[11px] font-semibold ${unit.lbl}`}>
                            {unit.label}
                          </div>
                        </div>
                      ))}
                    </div>

                    <p className="mt-4 text-xs text-slate-600">
                      {countdown.isLive
                        ? 'Competitions, exhibitions, and cultural showcases are live across campus stages.'
                        : `Scheduled start: ${formatTargetDate(settings.eventStartIso)}`}
                    </p>
                  </div>
                </motion.div>
              </div>
            </motion.div>
          </div>

          {/* 4-Column Solid Festival Scale Metric Strip */}
          <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: 'Competing Houses',
                value: teams.length,
                detail: 'Collegiate teams in action',
                bg: 'bg-cyan-50 border-cyan-200',
                valColor: 'text-cyan-800',
                bar: 'bg-cyan-600',
              },
              {
                label: 'Registered Candidates',
                value: candidates.length,
                detail: 'Competing across sections',
                bg: 'bg-indigo-50 border-indigo-200',
                valColor: 'text-indigo-800',
                bar: 'bg-indigo-600',
              },
              {
                label: 'Curated Programs',
                value: programs.length,
                detail: 'Individual & group events',
                bg: 'bg-rose-50 border-rose-200',
                valColor: 'text-rose-800',
                bar: 'bg-rose-600',
              },
              {
                label: settings.homeDisciplinesLabel?.trim() || 'Festival Disciplines',
                value: settings.homeDisciplinesValue?.trim() || settings.categories.length,
                detail:
                  settings.homeDisciplinesDetail?.trim() ||
                  `${stageVenues.length || 4} active campus stages`,
                bg: 'bg-amber-50 border-amber-200',
                valColor: 'text-amber-800',
                bar: 'bg-amber-500',
              },
            ].map((stat, idx) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 24, scale: 0.97 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.45, delay: idx * 0.07, ease: EASE_OUT_EXPO }}
                whileHover={{ y: -4 }}
                className={`overflow-hidden rounded-xl border ${stat.bg} shadow-xs transition-shadow hover:shadow-md`}
              >
                <div className={`h-1.5 w-full ${stat.bar}`} />
                <div className="px-5 py-4">
                  <p className="text-xs font-medium text-slate-600">{stat.label}</p>
                  <p className={`mt-1.5 font-mono-num text-3xl sm:text-4xl font-bold ${stat.valColor}`}>
                    {stat.value}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">{stat.detail}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </section>

        {/* SCROLL-LINKED KINETIC SPECTRUM RIBBON */}
        <div
          ref={ribbonRef}
          aria-hidden="true"
          className="my-6 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 py-5 select-none"
        >
          <motion.div
            style={{ x: ribbonShiftLeft }}
            className="flex items-center gap-8 whitespace-nowrap font-display text-lg sm:text-xl font-bold tracking-tight"
          >
            {[...ribbonTerms, ...ribbonTerms].map((term, i) => {
              const tone = [
                'text-cyan-700',
                'text-indigo-700',
                'text-rose-700',
                'text-amber-700',
                'text-emerald-700',
              ][i % 5];
              return (
                <span key={`r1-${i}`} className="inline-flex items-center gap-8">
                  <span className={tone}>{term}</span>
                  <span className="text-slate-300">/</span>
                </span>
              );
            })}
          </motion.div>
          <motion.div
            style={{ x: ribbonShiftRight }}
            className="mt-2.5 flex items-center gap-8 whitespace-nowrap text-xs sm:text-sm font-medium text-slate-500"
          >
            {[...ribbonTerms, ...ribbonTerms].reverse().map((term, i) => (
              <span key={`r2-${i}`} className="inline-flex items-center gap-8">
                <span>{term}</span>
                <span className="text-slate-300">·</span>
              </span>
            ))}
          </motion.div>
        </div>

        {/* 2. COLORFUL FESTIVAL DISCIPLINES & CATEGORIES (ASYMMETRIC BENTO GRID) */}
        <section className="py-14">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
            className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8"
          >
            <div>
              <p className="text-xs font-semibold text-indigo-700">Festival Spectrum</p>
              <h2 className="mt-1 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                Where Scientific Inquiry Meets Performing Arts
              </h2>
              <p className="mt-2 max-w-2xl text-sm sm:text-base text-slate-600">
                Explore every active competition track across {settings.festName}—from robotics and research exhibits to stage choreography and literary mastery.
              </p>
            </div>
            <button
              type="button"
              onClick={() => go(showResults ? 'results' : 'schedules')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-cyan-700 hover:text-cyan-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{showResults ? 'Inspect All Programs' : 'View Event Schedule'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-6 gap-5">
            {categoryCards.map((cat, idx) => {
              const Icon = cat.theme.icon;
              // Asymmetric bento layout: first 2 cards span 3 cols each, remaining span 2 cols each
              const spanClass =
                categoryCards.length >= 5
                  ? idx < 2
                    ? 'md:col-span-3'
                    : 'md:col-span-2'
                  : categoryCards.length === 4
                  ? 'md:col-span-3'
                  : 'md:col-span-2';

              return (
                <motion.div
                  key={cat.name}
                  initial={{ opacity: 0, y: 34, scale: 0.97 }}
                  whileInView={{ opacity: 1, y: 0, scale: 1 }}
                  viewport={{ once: true, amount: 0.18 }}
                  transition={{ duration: 0.52, delay: idx * 0.08, ease: EASE_OUT_EXPO }}
                  whileHover={{ y: -6 }}
                  onClick={() => go(showResults ? 'results' : 'schedules')}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      go(showResults ? 'results' : 'schedules');
                    }
                  }}
                  className={`group relative overflow-hidden rounded-2xl border ${cat.theme.surface} ${cat.theme.border} ${spanClass} shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between`}
                >
                  <div className={`h-1.5 w-full ${cat.theme.accentBar}`} />

                  <div className="p-6 sm:p-7 flex-1 flex flex-col justify-between gap-6">
                    <div>
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1.5">
                          <p className={`text-xs font-semibold ${cat.theme.kickerColor}`}>
                            {String(idx + 1).padStart(2, '0')}. Discipline Track
                          </p>
                          <h3 className="font-display text-2xl font-bold text-slate-900">
                            {cat.name}
                          </h3>
                        </div>
                        <div
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${cat.theme.iconBg} shadow-xs group-hover:scale-110 transition-transform duration-200`}
                        >
                          <Icon className="h-5 w-5" />
                        </div>
                      </div>

                      <p className="mt-3 text-xs font-medium text-slate-500 font-mono-num">
                        {cat.totalPrograms} scheduled programs · {cat.individualCount} Individual · {cat.groupCount} Group
                      </p>

                      {cat.samplePrograms.length > 0 && (
                        <ul className="mt-4 space-y-2 border-t border-slate-200/70 pt-4">
                          {cat.samplePrograms.map((prog) => (
                            <li
                              key={prog.id}
                              className="flex items-center justify-between gap-3 text-sm text-slate-700"
                            >
                              <span className="font-medium truncate">{prog.name}</span>
                              <span className="text-xs text-slate-500 shrink-0">
                                {prog.stage}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-200/70 pt-4 text-xs font-semibold">
                      <span className={cat.theme.iconColor}>
                        {showResults ? 'View Track Programs & Results' : 'View Track Schedule'}
                      </span>
                      <ArrowRight
                        className={`h-4 w-4 ${cat.theme.iconColor} group-hover:translate-x-1 transition-transform`}
                      />
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* 3. COMPETING HOUSES SHOWCASE (SPIRIT & ROSTER ONLY — NO POINTS OR LEADERBOARD) */}
        <section className="py-14">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
            className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8"
          >
            <div>
              <p className="text-xs font-semibold text-rose-700">Participating Houses</p>
              <h2 className="mt-1 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                Meet the Competing Teams
              </h2>
              <p className="mt-2 max-w-2xl text-sm sm:text-base text-slate-600">
                Each house brings its own identity, creative captains, and student roster across Senior and Junior divisions.
              </p>
            </div>
            {showDashboard && (
              <button
                type="button"
                onClick={() => go('dashboard')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-rose-700 hover:text-rose-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Check Standings on Live Dashboard</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </motion.div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {teams.map((team, idx) => {
              const memberCount = candidates.filter((c) => c.teamId === team.id).length;
              return (
                <motion.div
                  key={team.id}
                  initial={{ opacity: 0, y: 30, rotateX: 6 }}
                  whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.5, delay: idx * 0.08, ease: EASE_OUT_EXPO }}
                  whileHover={{ y: -6 }}
                  className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
                >
                  {/* Solid House Color Banner */}
                  <div
                    className="relative px-6 py-7 text-white overflow-hidden"
                    style={{
                      backgroundColor: team.accentColor,
                    }}
                  >
                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <span className="font-mono-num text-xs font-bold tracking-wider uppercase text-white/85">
                        House {team.code}
                      </span>
                      <span className="font-mono-num text-xs text-white/85">
                        {memberCount} members
                      </span>
                    </div>
                    <h3 className="relative z-10 mt-3 font-display text-2xl font-bold leading-tight">
                      {team.name}
                    </h3>
                  </div>

                  <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {team.motto || 'Representing scientific rigor and artistic excellence.'}
                    </p>
                    <div className="border-t border-slate-200 pt-3.5 flex items-center justify-between text-xs text-slate-500">
                      <span>Captain: <strong className="text-slate-800 font-semibold">{team.leaderName || 'Team Secretariat'}</strong></span>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* 4. FEATURED FESTIVAL MOMENTS (SCROLL-PARALLAX GALLERY PREVIEW) */}
        {featuredGallery.length > 0 && (
          <section ref={gallerySectionRef} className="py-14">
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
              className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8"
            >
              <div>
                <p className="text-xs font-semibold text-emerald-700">Visual Archive</p>
                <h2 className="mt-1 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                  Moments in Motion Across Campus
                </h2>
                <p className="mt-2 max-w-2xl text-sm sm:text-base text-slate-600">
                  Stage performances, science models, and behind-the-scenes highlights captured by teams and official photographers.
                </p>
              </div>
              <button
                type="button"
                onClick={() => go('gallery')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Open Full Media Gallery</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </motion.div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {featuredGallery.map((photo, idx) => {
                const parallaxY = idx % 2 === 0 ? colShiftUp : colShiftDown;
                const broken = failedImages[photo.id];
                return (
                  <motion.article
                    key={photo.id}
                    style={{ y: parallaxY }}
                    initial={{ opacity: 0, scale: 0.95 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true, amount: 0.15 }}
                    transition={{ duration: 0.55, delay: idx * 0.08, ease: EASE_OUT_EXPO }}
                    whileHover={{ scale: 1.02 }}
                    onClick={() => go('gallery')}
                    className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs hover:shadow-md transition-shadow cursor-pointer"
                  >
                    <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
                      {!broken ? (
                        <img
                          src={photo.imageUrl}
                          alt={photo.title}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [photo.id]: true }))
                          }
                          className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center p-5 text-center text-indigo-800">
                          <ImageIcon className="h-8 w-8 opacity-60 mb-2" />
                          <span className="text-xs font-semibold">{photo.title}</span>
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 bg-slate-900/80 px-4 py-3 text-white">
                        <p className="text-[11px] font-medium text-slate-200">
                          {photo.eventCategory} · {photo.teamName}
                        </p>
                        <h3 className="font-display text-sm font-bold leading-snug line-clamp-1">
                          {photo.title}
                        </h3>
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          </section>
        )}

        {/* 5. VIBRANT EXPLORE PORTAL PATHWAYS BANNER */}
        <motion.section
          initial={{ opacity: 0, y: 32 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
          className="pt-10"
        >
          <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 p-8 sm:p-12 text-white shadow-md">
            <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1.5 bg-[#DC1E1E]" />

            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-3">
                <p className="text-xs font-semibold text-amber-200">
                  Official Festival Portal
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-tight [text-wrap:balance]">
                  Ready to Explore Standings, Official Results, or Stage Highlights?
                </h2>
                <p className="max-w-xl text-sm sm:text-base text-white/85 leading-relaxed">
                  Track live house points and individual champions on the Live Dashboard, inspect event winners in Results, browse the campus gallery, or sign in to manage your team roster.
                </p>
              </div>

              <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {showDashboard ? (
                  <motion.button
                    type="button"
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => go('dashboard')}
                    className="flex items-center justify-between gap-2 rounded-xl bg-white px-4 py-3.5 text-sm font-semibold text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Trophy className="h-4 w-4 text-amber-600" />
                      <span>Live Dashboard</span>
                    </span>
                    <ArrowRight className="h-4 w-4 text-slate-400" />
                  </motion.button>
                ) : (
                  <motion.button
                    type="button"
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => go('schedules')}
                    className="flex items-center justify-between gap-2 rounded-xl bg-white px-4 py-3.5 text-sm font-semibold text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-cyan-700" />
                      <span>Schedules</span>
                    </span>
                    <ArrowRight className="h-4 w-4 text-slate-400" />
                  </motion.button>
                )}

                {showResults && (
                  <motion.button
                    type="button"
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => go('results')}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/30 bg-white/15 px-4 py-3.5 text-sm font-semibold text-white hover:bg-white/25 transition-colors backdrop-blur-sm cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Layers className="h-4 w-4 text-cyan-200" />
                      <span>Official Results</span>
                    </span>
                    <ArrowRight className="h-4 w-4 text-white/75" />
                  </motion.button>
                )}

                <motion.button
                  type="button"
                  whileHover={{ y: -3 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => go('gallery')}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/30 bg-white/15 px-4 py-3.5 text-sm font-semibold text-white hover:bg-white/25 transition-colors backdrop-blur-sm cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <ImageIcon className="h-4 w-4 text-emerald-200" />
                    <span>Media Gallery</span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-white/75" />
                </motion.button>

                <motion.button
                  type="button"
                  whileHover={{ y: -3 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={onOpenLogin}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/30 bg-white/15 px-4 py-3.5 text-sm font-semibold text-white hover:bg-white/25 transition-colors backdrop-blur-sm cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Users className="h-4 w-4 text-amber-200" />
                    <span>Portal Sign In</span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-white/75" />
                </motion.button>
              </div>
            </div>
          </div>
        </motion.section>
      </div>
    </div>
  );
}
