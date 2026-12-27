import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Image as ImageIcon, Maximize2, X } from 'lucide-react';
import { useFestival } from '../context/FestivalContext';
import { AnimatedNumber, MOTION_EASE, SPRING_SNAPPY, VIEWPORT_ONCE } from './MotionPrimitives';
import type { GalleryCategory, GalleryPhoto } from '../types/festival';

export function GallerySection() {
  const { gallery, teams, settings, settingsLoaded } = useFestival();
  const [catFilter, setCatFilter] = useState<GalleryCategory | 'All'>('All');
  const [teamFilter, setTeamFilter] = useState<string>('All');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const galleryCategoryTabs = useMemo(() => {
    const list: string[] = ['All', ...settings.categories];
    if (!list.includes('General')) list.push('General');
    return list;
  }, [settings.categories]);

  useEffect(() => {
    if (catFilter !== 'All' && !galleryCategoryTabs.includes(catFilter)) {
      setCatFilter('All');
    }
  }, [galleryCategoryTabs, catFilter]);

  const approvedPhotos = useMemo(() => {
    return gallery
      .filter((p) => p.status === 'approved')
      .filter((p) => {
        if (catFilter !== 'All' && p.eventCategory !== catFilter) return false;
        if (teamFilter !== 'All' && p.teamId !== teamFilter) return false;
        return true;
      })
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [gallery, catFilter, teamFilter]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIndex(null);
      if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) => (prev === null ? null : (prev + 1) % approvedPhotos.length));
      }
      if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev - 1 + approvedPhotos.length) % approvedPhotos.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, approvedPhotos.length]);

  const activePhoto: GalleryPhoto | null =
    lightboxIndex !== null && approvedPhotos[lightboxIndex] ? approvedPhotos[lightboxIndex] : null;

  return (
    <div className="relative z-10 mx-auto max-w-[1280px] px-5 sm:px-8 pt-10 pb-24">
      {/* Editorial Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 border-b border-slate-200/90 pb-8">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#15803D]">Photo Archive</p>
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-950">
            Media Gallery
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-2xl leading-relaxed">
            Stage moments, exhibitions, and team highlights captured across the festival.
          </p>
        </div>
        <div className="shrink-0 sm:text-right">
          <p className="text-xs font-medium text-slate-500">Photographs</p>
          <p
            className={`mt-0.5 font-bold tracking-tight text-slate-950 ${
              settingsLoaded
                ? 'font-mono-num text-3xl sm:text-4xl'
                : 'font-display text-xl sm:text-2xl text-slate-400'
            }`}
          >
            {settingsLoaded ? <AnimatedNumber value={approvedPhotos.length} /> : 'Loading...'}
          </p>
        </div>
      </header>

      {/* Filter Bar */}
      <div className="mt-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {galleryCategoryTabs.map((cat) => {
            const active = catFilter === cat;
            return (
              <motion.button
                key={cat}
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => {
                  setCatFilter(cat);
                  setLightboxIndex(null);
                }}
                className={`relative rounded-full px-4 py-1.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-[#15803D]'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="gallery-cat-pill"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-full bg-[#E8F8EE]"
                  />
                )}
                <span className="relative z-10">{cat}</span>
              </motion.button>
            );
          })}
        </div>

        <select
          aria-label="Filter gallery by team"
          value={teamFilter}
          onChange={(e) => {
            setTeamFilter(e.target.value);
            setLightboxIndex(null);
          }}
          className="w-full md:w-60 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 transition-colors focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-emerald-600/15 shadow-xs"
        >
          <option value="All">All Teams &amp; Central</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>

      {/* Editorial Bento Photo Grid */}
      {!settingsLoaded ? (
        <div className="mt-8 rounded-2xl border border-slate-200/90 bg-white p-14 text-center text-sm font-medium text-slate-400 shadow-xs">
          Loading...
        </div>
      ) : (
        <AnimatePresence mode="wait">
          <motion.div
            key={`${catFilter}-${teamFilter}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: MOTION_EASE }}
            className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {approvedPhotos.map((photo, index) => {
              const isFeatured =
                catFilter === 'All' &&
                teamFilter === 'All' &&
                approvedPhotos.length >= 4 &&
                index === 0;

              return (
                <motion.figure
                  key={photo.id}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={VIEWPORT_ONCE}
                  whileHover={{ y: -3, transition: { duration: 0.16, ease: MOTION_EASE } }}
                  transition={{ duration: 0.3, delay: Math.min(index * 0.04, 0.2), ease: MOTION_EASE }}
                  className={`group flex flex-col ${isFeatured ? 'sm:col-span-2' : ''}`}
                >
              <button
                type="button"
                onClick={() => setLightboxIndex(index)}
                className={`relative w-full overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-100 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
                  isFeatured ? 'aspect-[16/9]' : 'aspect-[4/3]'
                }`}
              >
                {!failedImages[photo.id] ? (
                  <img
                    src={photo.imageUrl}
                    alt={photo.title}
                    referrerPolicy="no-referrer"
                    onError={() => setFailedImages((prev) => ({ ...prev, [photo.id]: true }))}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-slate-100 p-6 text-center">
                    <ImageIcon className="h-9 w-9 text-slate-400 mb-2" />
                    <span className="text-xs text-slate-500">{photo.title}</span>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-end p-4">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3.5 py-1.5 text-xs font-semibold text-slate-900 shadow-sm">
                    <Maximize2 className="h-3.5 w-3.5 text-[#15803D]" />
                    <span>Inspect</span>
                  </span>
                </div>
              </button>

              <figcaption className="pt-3.5 px-1 flex flex-col flex-1 justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-[#15803D]">{photo.eventCategory}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span>{photo.teamName}</span>
                  </div>
                  <h2 className="mt-1 font-display text-lg font-bold tracking-tight text-slate-950 leading-snug">
                    {photo.title}
                  </h2>
                  {photo.caption && (
                    <p className="mt-1 text-sm text-slate-600 leading-relaxed line-clamp-2">
                      {photo.caption}
                    </p>
                  )}
                </div>
                <p className="mt-2.5 text-xs text-slate-400">
                  Photo by <span className="text-slate-600 font-medium">{photo.uploaderName}</span>
                </p>
              </figcaption>
            </motion.figure>
          );
        })}

        {approvedPhotos.length === 0 && (
          <div className="col-span-full rounded-2xl border border-slate-200/90 bg-white p-14 text-center space-y-2 shadow-xs">
            <ImageIcon className="mx-auto h-9 w-9 text-slate-300" />
            <p className="font-display text-lg font-bold text-slate-900">No Photographs Found</p>
            <p className="text-sm text-slate-500">
              No approved photographs match this filter yet.
            </p>
          </div>
        )}
          </motion.div>
        </AnimatePresence>
      )}

      {/* Full-Screen Museum Lightbox Viewer */}
      <AnimatePresence>
        {activePhoto && lightboxIndex !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxIndex(null)}
            className="fixed inset-0 z-[80] flex items-center justify-center bg-neutral-950/92 p-4 sm:p-8 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-5xl overflow-hidden rounded-2xl bg-white shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Close lightbox"
                className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-slate-900 transition-colors hover:bg-[#E8F8EE] hover:text-[#15803D] cursor-pointer shadow-sm"
              >
                <X className="h-5 w-5" />
              </button>

              {approvedPhotos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIndex((lightboxIndex - 1 + approvedPhotos.length) % approvedPhotos.length)
                    }
                    aria-label="Previous photograph"
                    className="absolute left-4 top-1/2 -translate-y-1/2 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-slate-900 transition-colors hover:bg-[#E8F8EE] hover:text-[#15803D] cursor-pointer shadow-sm"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLightboxIndex((lightboxIndex + 1) % approvedPhotos.length)}
                    aria-label="Next photograph"
                    className="absolute right-4 top-1/2 -translate-y-1/2 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-slate-900 transition-colors hover:bg-[#E8F8EE] hover:text-[#15803D] cursor-pointer shadow-sm"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}

              <div className="bg-neutral-950 flex items-center justify-center max-h-[70vh] overflow-hidden">
                <AnimatePresence mode="wait">
                  <motion.img
                    key={activePhoto.id}
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={{ duration: 0.2, ease: MOTION_EASE }}
                    src={activePhoto.imageUrl}
                    alt={activePhoto.title}
                    referrerPolicy="no-referrer"
                    className="max-h-[70vh] w-auto object-contain"
                  />
                </AnimatePresence>
              </div>

              <div className="p-6 border-t border-slate-100 bg-white flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="text-[#15803D] font-semibold">{activePhoto.eventCategory}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span>{activePhoto.teamName}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span>Uploaded by {activePhoto.uploaderName}</span>
                  </div>
                  <h3 className="mt-1.5 font-display text-xl font-bold text-slate-950">
                    {activePhoto.title}
                  </h3>
                  {activePhoto.caption && (
                    <p className="mt-1 text-sm text-slate-600">{activePhoto.caption}</p>
                  )}
                </div>
                <span className="font-mono-num text-xs font-medium text-slate-500 shrink-0">
                  {lightboxIndex + 1} / {approvedPhotos.length}
                </span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
