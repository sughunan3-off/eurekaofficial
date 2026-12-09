import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Image as ImageIcon, Maximize2, X } from 'lucide-react';
import { useFestival } from '../context/FestivalContext';
import type { GalleryCategory, GalleryPhoto } from '../types/festival';

export function GallerySection() {
  const { gallery, teams, settings } = useFestival();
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
    <div className="relative z-10 mx-auto max-w-[1380px] px-5 sm:px-8 pt-10 pb-20">
      <div className="border-b border-slate-200 pb-8">
        <p className="text-xs font-semibold text-cyan-700">Documentary Photo Archive</p>
        <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold text-slate-900">Media Gallery</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Curated stage moments, scientific exhibitions, and house highlights approved by the Media Desk.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="mt-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 w-fit shadow-xs">
          {galleryCategoryTabs.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCatFilter(cat);
                setLightboxIndex(null);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                catFilter === cat
                  ? 'bg-cyan-700 text-white font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter gallery by team"
          value={teamFilter}
          onChange={(e) => {
            setTeamFilter(e.target.value);
            setLightboxIndex(null);
          }}
          className="w-full md:w-60 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none shadow-xs"
        >
          <option value="All">All Teams &amp; Central</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>

      {/* Responsive Editorial Photo Grid */}
      <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {approvedPhotos.map((photo, index) => (
          <motion.figure
            key={photo.id}
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.1 }}
            transition={{ duration: 0.25 }}
            className="group overflow-hidden rounded-xl border border-slate-200 bg-white/95 shadow-xs backdrop-blur-md flex flex-col"
          >
            <button
              type="button"
              onClick={() => setLightboxIndex(index)}
              className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-700"
            >
              {!failedImages[photo.id] ? (
                <img
                  src={photo.imageUrl}
                  alt={photo.title}
                  referrerPolicy="no-referrer"
                  onError={() => setFailedImages((prev) => ({ ...prev, [photo.id]: true }))}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center bg-slate-100 p-6 text-center">
                  <ImageIcon className="h-9 w-9 text-slate-400 mb-2" />
                  <span className="text-xs text-slate-500">{photo.title}</span>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-end p-3">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-white/95 px-2.5 py-1 text-xs font-semibold text-slate-900 shadow-sm">
                  <Maximize2 className="h-3.5 w-3.5 text-cyan-700" />
                  Inspect
                </span>
              </div>
            </button>

            <figcaption className="flex flex-1 flex-col justify-between p-5">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="text-cyan-700 font-semibold">{photo.eventCategory}</span>
                  <span aria-hidden="true">·</span>
                  <span>{photo.teamName}</span>
                </div>
                <h2 className="mt-1.5 font-display text-lg font-semibold text-slate-900 leading-snug">
                  {photo.title}
                </h2>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed line-clamp-2">
                  {photo.caption}
                </p>
              </div>
              <p className="mt-4 border-t border-slate-200 pt-3 text-xs text-slate-500">
                Credit: <span className="text-slate-700 font-medium">{photo.uploaderName}</span>
              </p>
            </figcaption>
          </motion.figure>
        ))}

        {approvedPhotos.length === 0 && (
          <div className="col-span-full rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500 shadow-xs">
            No approved photographs match this filter yet.
          </div>
        )}
      </div>

      {/* Full-Screen Lightbox Viewer */}
      <AnimatePresence>
        {activePhoto && lightboxIndex !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxIndex(null)}
            className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/85 p-4 sm:p-8 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-5xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Close lightbox"
                className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white/95 text-slate-900 hover:border-cyan-600 transition-colors cursor-pointer shadow-sm"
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
                    className="absolute left-4 top-1/2 -translate-y-1/2 z-10 flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white/95 text-slate-900 hover:border-cyan-600 transition-colors cursor-pointer shadow-sm"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLightboxIndex((lightboxIndex + 1) % approvedPhotos.length)}
                    aria-label="Next photograph"
                    className="absolute right-4 top-1/2 -translate-y-1/2 z-10 flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white/95 text-slate-900 hover:border-cyan-600 transition-colors cursor-pointer shadow-sm"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}

              <div className="bg-slate-950 flex items-center justify-center max-h-[70vh] overflow-hidden">
                <img
                  src={activePhoto.imageUrl}
                  alt={activePhoto.title}
                  referrerPolicy="no-referrer"
                  className="max-h-[70vh] w-auto object-contain"
                />
              </div>

              <div className="p-6 border-t border-slate-200 bg-white flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-500">
                    <span className="text-cyan-700 font-semibold">{activePhoto.eventCategory}</span>
                    <span className="mx-1.5">·</span>
                    <span>{activePhoto.teamName}</span>
                    <span className="mx-1.5">·</span>
                    <span>Uploaded by {activePhoto.uploaderName}</span>
                  </div>
                  <h3 className="mt-1.5 font-display text-xl font-bold text-slate-900">
                    {activePhoto.title}
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">{activePhoto.caption}</p>
                </div>
                <span className="font-mono-num text-xs text-slate-500 shrink-0">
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
