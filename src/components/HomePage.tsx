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
import type { GalleryPhoto, PageView } from '../types/festival';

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

const CATEGORY_ICONS = [Atom, Palette, BookOpen, Mic2, Compass];

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

interface FeaturedGalleryParallaxProps {
  photos: GalleryPhoto[];
  failedImages: Record<string, boolean>;
  onImageError: (id: string) => void;
  onOpenGallery: () => void;
}

function FeaturedGalleryParallax({
  photos,
  failedImages,
  onImageError,
  onOpenGallery,
}: FeaturedGalleryParallaxProps) {
  const gallerySectionRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress: galleryScroll } = useScroll({
    target: gallerySectionRef,
    offset: ['start end', 'end start'],
  });
  const colShiftUp = useTransform(galleryScroll, [0, 1], [20, -20]);
  const colShiftDown = useTransform(galleryScroll, [0, 1], [-16, 18]);

  return (
    <section ref={gallerySectionRef} className="py-16 border-t border-slate-200/80">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
        className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10"
      >
        <div>
          <p className="text-xs font-semibold text-[#15803D]">Visual Archive</p>
          <h2 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 [text-wrap:balance]">
            Moments Across Campus
          </h2>
          <p className="mt-2 max-w-2xl text-sm sm:text-base text-slate-600">
            Performances, exhibitions, and highlights captured by teams and official photographers.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenGallery}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#15803D] hover:text-[#166534] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Open Gallery</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </motion.div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {photos.map((photo, idx) => {
          const parallaxY = idx % 2 === 0 ? colShiftUp : colShiftDown;
          const broken = failedImages[photo.id];
          return (
            <motion.article
              key={photo.id}
              style={{ y: parallaxY }}
              initial={{ opacity: 0, scale: 0.96 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.48, delay: idx * 0.06, ease: EASE_OUT_EXPO }}
              onClick={onOpenGallery}
              className="group overflow-hidden rounded-2xl border border-slate-200/80 bg-white cursor-pointer"
            >
              <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
                {!broken ? (
                  <img
                    src={photo.imageUrl}
                    alt={photo.title}
                    referrerPolicy="no-referrer"
                    onError={() => onImageError(photo.id)}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center p-5 text-center text-slate-500">
                    <ImageIcon className="h-8 w-8 opacity-50 mb-2" />
                    <span className="text-xs font-medium">{photo.title}</span>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                  <p className="text-[11px] font-medium text-white/80">
                    {photo.eventCategory} · {photo.teamName}
                  </p>
                  <h3 className="mt-0.5 font-display text-sm font-semibold leading-snug line-clamp-1">
                    {photo.title}
                  </h3>
                </div>
              </div>
            </motion.article>
          );
        })}
      </div>
    </section>
  );
}

export function HomePage({ onNavigate, onOpenLogin }: HomePageProps) {
  const { session, settings, settingsLoaded, teams, candidates, programs, gallery } = useFestival();
  const isAdmin = session?.role === 'admin';
  const showDashboard = !settings.hidePublicDashboard || isAdmin;
  const showResults = !settings.hidePublicResults || isAdmin;
  const [countdown, setCountdown] = useState<CountdownParts>(() => getCountdown(settings.eventStartIso));
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 160,
    damping: 26,
    restDelta: 0.001,
  });

  const heroRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroContentY = useTransform(heroScroll, [0, 1], [0, 18]);

  const ribbonRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress: ribbonScroll } = useScroll({
    target: ribbonRef,
    offset: ['start end', 'end start'],
  });
  const ribbonShiftLeft = useTransform(ribbonScroll, [0, 1], ['2%', '-12%']);
  const ribbonShiftRight = useTransform(ribbonScroll, [0, 1], ['-8%', '5%']);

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
        Icon: CATEGORY_ICONS[index % CATEGORY_ICONS.length],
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
      {/* Subtle Top Scroll Progress Indicator */}
      <motion.div
        aria-hidden="true"
        style={{ scaleX: smoothProgress, transformOrigin: '0% 50%' }}
        className="fixed top-0 left-0 right-0 z-[60] h-[2px] bg-[#15803D] pointer-events-none"
      />

      <div className="mx-auto max-w-[1280px] px-5 sm:px-8 pb-24">
        {/* 1. CLEAN EDITORIAL HERO SECTION */}
        <section ref={heroRef} className="pt-10 pb-12 sm:pt-14 sm:pb-16">
          <motion.div
            style={{ y: heroContentY }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch"
          >
            {/* Left: Editorial Copy */}
            <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
              {settingsLoaded && settings.logoUrl && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
                >
                  <img
                    src={settings.logoUrl}
                    alt={`${settings.festName} emblem`}
                    referrerPolicy="no-referrer"
                    className="h-12 sm:h-14 w-auto max-w-[180px] object-contain"
                  />
                </motion.div>
              )}

              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
                className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-slate-600"
              >
                <span className="font-semibold text-[#15803D]">
                  {settingsLoaded ? settings.dates : 'Loading...'}
                </span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="inline-flex items-center gap-1 text-slate-600">
                  <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  {settingsLoaded ? settings.venue : 'Loading...'}
                </span>
              </motion.div>

              <div className="space-y-4">
                <motion.h1
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.52, delay: 0.06, ease: EASE_OUT_EXPO }}
                  className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-slate-950 leading-[1.04] [text-wrap:balance]"
                >
                  {settingsLoaded ? settings.festName : 'Loading...'}
                </motion.h1>

                {settingsLoaded && settings.festivalTheme?.trim() && (
                  <motion.p
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.48, delay: 0.12, ease: EASE_OUT_EXPO }}
                    className="font-display text-lg sm:text-xl font-medium text-[#15803D] tracking-tight"
                  >
                    Theme: <span className="text-slate-900 font-semibold">{settings.festivalTheme.trim()}</span>
                  </motion.p>
                )}
              </div>

              <motion.p
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.16, ease: EASE_OUT_EXPO }}
                className="max-w-xl text-base sm:text-lg text-slate-600 leading-relaxed"
              >
                {settingsLoaded ? settings.tagline : 'Loading...'}
              </motion.p>

              {/* Primary Action Row */}
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.22, ease: EASE_OUT_EXPO }}
                className="flex flex-wrap items-center gap-3 pt-2"
              >
                {showDashboard ? (
                  <button
                    type="button"
                    onClick={() => go('dashboard')}
                    className="inline-flex items-center gap-2 rounded-full bg-[#15803D] px-6 py-3 text-sm font-semibold text-white transition-all hover:bg-[#166534] active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Open Dashboard</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => go('schedules')}
                    className="inline-flex items-center gap-2 rounded-full bg-[#15803D] px-6 py-3 text-sm font-semibold text-white transition-all hover:bg-[#166534] active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>View Schedule</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}

                {showResults && (
                  <button
                    type="button"
                    onClick={() => go('results')}
                    className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-5 py-3 text-sm font-medium text-slate-800 transition-colors hover:border-emerald-300 hover:bg-[#E8F8EE]/60 hover:text-[#15803D] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Results</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-5 py-3 text-sm font-medium text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Team Login</span>
                </button>
              </motion.div>
            </div>

            {/* Right: Minimalist Editorial Countdown Card */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.16, ease: EASE_OUT_EXPO }}
              className="lg:col-span-5 flex"
            >
              <div className="flex w-full flex-col justify-between rounded-3xl border border-slate-200/90 bg-white p-7 sm:p-9 shadow-sm shadow-slate-900/5">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[#15803D]">
                    {!settingsLoaded
                      ? 'Loading...'
                      : countdown.isLive
                        ? 'Festival In Progress'
                        : 'Countdown to Opening'}
                  </p>
                  <p className="text-sm text-slate-500">
                    {settingsLoaded ? settings.sections.join(' · ') : 'Loading...'}
                  </p>
                </div>

                <div className="my-8 grid grid-cols-4 divide-x divide-slate-200/80 border-y border-slate-200/80 py-6">
                  {[
                    { label: 'Days', value: settingsLoaded ? countdown.days : '--', accent: false },
                    { label: 'Hours', value: settingsLoaded ? countdown.hours : '--', accent: false },
                    { label: 'Mins', value: settingsLoaded ? countdown.minutes : '--', accent: false },
                    { label: 'Secs', value: settingsLoaded ? countdown.seconds : '--', accent: true },
                  ].map((unit) => (
                    <div key={unit.label} className="px-2 text-center">
                      <motion.div
                        key={`${unit.label}-${unit.value}`}
                        initial={{ opacity: 0.6, y: -3 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.18 }}
                        className={`font-mono-num text-2xl sm:text-4xl font-bold tracking-tight ${
                          unit.accent ? 'text-[#15803D]' : 'text-slate-950'
                        }`}
                      >
                        {unit.value}
                      </motion.div>
                      <div className="mt-1.5 text-xs font-medium text-slate-500">
                        {unit.label}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    {!settingsLoaded
                      ? 'Loading...'
                      : countdown.isLive
                        ? 'Events are live across campus stages.'
                        : `Starts ${formatTargetDate(settings.eventStartIso)}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => go('schedules')}
                    className="inline-flex items-center gap-1 font-semibold text-[#15803D] hover:text-[#166534] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Timetable</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>

          {/* Single-Row Architectural Metrics Strip */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            className="mt-12 grid grid-cols-2 lg:grid-cols-4 rounded-2xl border border-slate-200/90 bg-white divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 shadow-xs"
          >
            {[
              {
                label: 'Competing Teams',
                value: settingsLoaded ? teams.length : 'Loading...',
                detail: settingsLoaded ? 'Active houses this season' : 'Loading...',
              },
              {
                label: 'Registered Candidates',
                value: settingsLoaded ? candidates.length : 'Loading...',
                detail: settingsLoaded ? 'Across all sections' : 'Loading...',
              },
              {
                label: 'Curated Programs',
                value: settingsLoaded ? programs.length : 'Loading...',
                detail: settingsLoaded ? 'Individual & group events' : 'Loading...',
              },
              {
                label: settingsLoaded
                  ? settings.homeDisciplinesLabel?.trim() || 'Festival Disciplines'
                  : 'Loading...',
                value: settingsLoaded
                  ? settings.homeDisciplinesValue?.trim() || settings.categories.length
                  : 'Loading...',
                detail: settingsLoaded
                  ? settings.homeDisciplinesDetail?.trim() ||
                    `${stageVenues.length || 4} active campus stages`
                  : 'Loading...',
              },
            ].map((stat, idx) => (
              <div
                key={idx}
                className={`px-6 py-6 sm:px-7 ${
                  idx % 2 === 1 ? 'border-l border-slate-200/80 lg:border-l-0' : ''
                }`}
              >
                <p className="text-xs font-medium text-slate-500">{stat.label}</p>
                <p
                  className={`mt-2 font-bold tracking-tight text-slate-950 ${
                    settingsLoaded
                      ? 'font-mono-num text-3xl sm:text-4xl'
                      : 'font-display text-xl sm:text-2xl text-slate-400'
                  }`}
                >
                  {stat.value}
                </p>
                <p className="mt-1 text-xs text-slate-500">{stat.detail}</p>
              </div>
            ))}
          </motion.div>
        </section>

        {/* SUBTLE EDITORIAL SPECTRUM RIBBON */}
        <div
          ref={ribbonRef}
          aria-hidden="true"
          className="my-4 overflow-hidden border-y border-slate-200/80 py-5 select-none"
        >
          {settingsLoaded ? (
            <>
              <motion.div
                style={{ x: ribbonShiftLeft }}
                className="flex items-center gap-8 whitespace-nowrap font-display text-lg sm:text-xl font-semibold tracking-tight text-slate-900"
              >
                {[...ribbonTerms, ...ribbonTerms].map((term, i) => (
                  <span key={`r1-${i}`} className="inline-flex items-center gap-8">
                    <span className={i % 3 === 0 ? 'text-[#15803D]' : 'text-slate-800'}>{term}</span>
                    <span className="text-slate-300">·</span>
                  </span>
                ))}
              </motion.div>
              <motion.div
                style={{ x: ribbonShiftRight }}
                className="mt-2 flex items-center gap-8 whitespace-nowrap text-xs sm:text-sm font-medium text-slate-400"
              >
                {[...ribbonTerms, ...ribbonTerms].reverse().map((term, i) => (
                  <span key={`r2-${i}`} className="inline-flex items-center gap-8">
                    <span>{term}</span>
                    <span className="text-slate-200">/</span>
                  </span>
                ))}
              </motion.div>
            </>
          ) : (
            <p className="text-center font-display text-sm font-medium text-slate-400">
              Loading...
            </p>
          )}
        </div>

        {/* 2. DISCIPLINES & TRACKS (CLEAN BENTO GRID) */}
        <section className="py-16">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10"
          >
            <div>
              <p className="text-xs font-semibold text-[#15803D]">Festival Tracks</p>
              <h2 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 [text-wrap:balance]">
                Where Scientific Inquiry Meets Performing Arts
              </h2>
              <p className="mt-2 max-w-2xl text-sm sm:text-base text-slate-600">
                {settingsLoaded
                  ? `Explore every active competition track across ${settings.festName}—from exhibits and literary sessions to stage performances.`
                  : 'Loading...'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => go(showResults ? 'results' : 'schedules')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#15803D] hover:text-[#166534] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{showResults ? 'Inspect All Programs' : 'View Event Schedule'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </motion.div>

          {settingsLoaded ? (
          <div className="grid grid-cols-1 md:grid-cols-6 gap-5">
            {categoryCards.map((cat, idx) => {
              const Icon = cat.Icon;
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
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.16 }}
                  transition={{ duration: 0.45, delay: idx * 0.06, ease: EASE_OUT_EXPO }}
                  whileHover={{ y: -4 }}
                  onClick={() => go(showResults ? 'results' : 'schedules')}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      go(showResults ? 'results' : 'schedules');
                    }
                  }}
                  className={`group rounded-2xl border border-slate-200/90 bg-white ${spanClass} p-6 sm:p-7 transition-all hover:border-emerald-300 hover:shadow-md hover:shadow-slate-900/5 cursor-pointer flex flex-col justify-between gap-6`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1.5">
                        <p className="font-mono-num text-xs font-medium text-[#15803D]">
                          {String(idx + 1).padStart(2, '0')}. Track
                        </p>
                        <h3 className="font-display text-2xl font-bold tracking-tight text-slate-950">
                          {cat.name}
                        </h3>
                      </div>
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F8EE] text-[#15803D] transition-colors group-hover:bg-[#15803D] group-hover:text-white">
                        <Icon className="h-5 w-5" />
                      </div>
                    </div>

                    <p className="mt-3 text-xs text-slate-500 font-mono-num">
                      {cat.totalPrograms} programs · {cat.individualCount} Individual · {cat.groupCount} Group
                    </p>

                    {cat.samplePrograms.length > 0 && (
                      <ul className="mt-5 space-y-2.5 border-t border-slate-100 pt-4">
                        {cat.samplePrograms.map((prog) => (
                          <li
                            key={prog.id}
                            className="flex items-center justify-between gap-3 text-sm text-slate-700"
                          >
                            <span className="font-medium truncate">{prog.name}</span>
                            <span className="text-xs text-slate-400 shrink-0">
                              {prog.stage}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-xs font-semibold text-slate-700 group-hover:text-[#15803D] transition-colors">
                    <span>{showResults ? 'Explore track' : 'View schedule'}</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </div>
                </motion.div>
              );
            })}
          </div>
          ) : (
            <div className="rounded-2xl border border-slate-200/90 bg-white p-10 text-center text-sm font-medium text-slate-400">
              Loading...
            </div>
          )}
        </section>

        {/* 3. COMPETING TEAMS SHOWCASE */}
        <section className="py-16 border-t border-slate-200/80">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10"
          >
            <div>
              <p className="text-xs font-semibold text-[#15803D]">Participating Houses</p>
              <h2 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 [text-wrap:balance]">
                Meet the Competing Teams
              </h2>
              <p className="mt-2 max-w-2xl text-sm sm:text-base text-slate-600">
                Each team brings its own captains, identity, and student roster across every division.
              </p>
            </div>
            {showDashboard && (
              <button
                type="button"
                onClick={() => go('dashboard')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#15803D] hover:text-[#166534] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>View Standings</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </motion.div>

          {settingsLoaded ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {teams.map((team, idx) => {
              const memberCount = candidates.filter((c) => c.teamId === team.id).length;
              return (
                <motion.div
                  key={team.id}
                  initial={{ opacity: 0, y: 22 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.45, delay: idx * 0.06, ease: EASE_OUT_EXPO }}
                  whileHover={{ y: -4 }}
                  className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white transition-all hover:shadow-md hover:shadow-slate-900/5 flex flex-col justify-between"
                >
                  <div
                    className="h-2 w-full"
                    style={{ backgroundColor: team.accentColor || '#15803D' }}
                    aria-hidden="true"
                  />
                  <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 font-mono-num">
                        <span className="font-medium text-slate-700">{team.code}</span>
                        <span>{memberCount} members</span>
                      </div>
                      <h3 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-950 leading-tight">
                        {team.name}
                      </h3>
                      <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                        {team.motto || 'Representing scientific rigor and artistic excellence.'}
                      </p>
                    </div>

                    <div className="border-t border-slate-100 pt-3.5 text-xs text-slate-500">
                      Captain:{' '}
                      <span className="font-semibold text-slate-800">
                        {team.leaderName || 'Team Secretariat'}
                      </span>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
          ) : (
            <div className="rounded-2xl border border-slate-200/90 bg-white p-10 text-center text-sm font-medium text-slate-400">
              Loading...
            </div>
          )}
        </section>

        {/* 4. FEATURED GALLERY PREVIEW */}
        {settingsLoaded && featuredGallery.length > 0 && (
          <FeaturedGalleryParallax
            photos={featuredGallery}
            failedImages={failedImages}
            onImageError={(id) => setFailedImages((prev) => ({ ...prev, [id]: true }))}
            onOpenGallery={() => go('gallery')}
          />
        )}

        {/* 5. CLEAN DARK PORTAL PATHWAYS BANNER */}
        <motion.section
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
          className="pt-12"
        >
          <div className="relative overflow-hidden rounded-3xl bg-slate-950 p-8 sm:p-12 text-white">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-3">
                <p className="text-xs font-semibold text-emerald-400">
                  Official Festival Portal
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-tight [text-wrap:balance]">
                  Explore Standings, Official Results, and Stage Highlights
                </h2>
                <p className="max-w-xl text-sm sm:text-base text-slate-300 leading-relaxed">
                  Follow live scores, inspect published winners, browse the photo archive, or sign in to manage your team.
                </p>
              </div>

              <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {showDashboard ? (
                  <button
                    type="button"
                    onClick={() => go('dashboard')}
                    className="flex items-center justify-between gap-2 rounded-full bg-[#15803D] px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#166534] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Trophy className="h-4 w-4" />
                      <span>Dashboard</span>
                    </span>
                    <ArrowRight className="h-4 w-4 opacity-80" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => go('schedules')}
                    className="flex items-center justify-between gap-2 rounded-full bg-[#15803D] px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#166534] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Calendar className="h-4 w-4" />
                      <span>Schedules</span>
                    </span>
                    <ArrowRight className="h-4 w-4 opacity-80" />
                  </button>
                )}

                {showResults && (
                  <button
                    type="button"
                    onClick={() => go('results')}
                    className="flex items-center justify-between gap-2 rounded-full border border-white/20 bg-white/5 px-5 py-3.5 text-sm font-medium text-white transition-colors hover:bg-white/15 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Layers className="h-4 w-4 text-emerald-300" />
                      <span>Results</span>
                    </span>
                    <ArrowRight className="h-4 w-4 opacity-70" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => go('gallery')}
                  className="flex items-center justify-between gap-2 rounded-full border border-white/20 bg-white/5 px-5 py-3.5 text-sm font-medium text-white transition-colors hover:bg-white/15 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <ImageIcon className="h-4 w-4 text-emerald-300" />
                    <span>Gallery</span>
                  </span>
                  <ArrowRight className="h-4 w-4 opacity-70" />
                </button>

                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="flex items-center justify-between gap-2 rounded-full border border-white/20 bg-white/5 px-5 py-3.5 text-sm font-medium text-white transition-colors hover:bg-white/15 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Users className="h-4 w-4 text-emerald-300" />
                    <span>Sign In</span>
                  </span>
                  <ArrowRight className="h-4 w-4 opacity-70" />
                </button>
              </div>
            </div>
          </div>
        </motion.section>
      </div>
    </div>
  );
}
