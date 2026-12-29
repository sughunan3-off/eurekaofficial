import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, FileText, Search } from 'lucide-react';
import { useFestival } from '../context/FestivalContext';
import { useToast } from '../context/ToastContext';
import { MOTION_EASE, SPRING_SNAPPY, VIEWPORT_ONCE } from './MotionPrimitives';
import type { DownloadCategory, DownloadItem } from '../types/festival';

const DOWNLOAD_CATS: (DownloadCategory | 'All')[] = ['All', 'Schedule', 'Rulebook', 'Brochure', 'Forms'];

export function DownloadsSection() {
  const { downloads, settings, programs } = useFestival();
  const { notify } = useToast();
  const [category, setCategory] = useState<DownloadCategory | 'All'>('All');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return downloads.filter((d) => {
      if (category !== 'All' && d.category !== category) return false;
      if (!q) return true;
      return d.title.toLowerCase().includes(q) || d.description.toLowerCase().includes(q);
    });
  }, [downloads, category, query]);

  const buildGeneratedDocument = (item: DownloadItem): string => {
    const lines = [
      `====================================================================`,
      `${settings.festName.toUpperCase()}`,
      `Document: ${item.title}`,
      `Category: ${item.category} | Venue: ${settings.venue}`,
      `Dates: ${settings.dates}`,
      `====================================================================`,
      '',
      item.description,
      '',
    ];

    if (item.category === 'Schedule') {
      lines.push('PROGRAM TIMETABLE:');
      for (const p of programs) {
        lines.push(`- ${p.scheduleTime} | ${p.name} (${p.category} · ${p.itemType}) — ${p.stage}`);
      }
    } else if (item.category === 'Rulebook') {
      lines.push('GLOBAL PARTICIPATION LIMITS:');
      lines.push(`- Maximum Individual Items per Candidate: ${settings.maxIndividualItems}`);
      lines.push(`- Maximum Group Items per Candidate: ${settings.maxGroupItems}`);
      lines.push('');
      lines.push('DUAL SCORING FORMULA (Total = Position + Grade):');
      lines.push(
        `- Individual Items (Team + Individual Champion): 1st=${settings.individualPos1}, 2nd=${settings.individualPos2}, 3rd=${settings.individualPos3} | Grade A=${settings.individualGradeA}, Grade B=${settings.individualGradeB}`
      );
      lines.push(
        `- Group Items (Team Leaderboard ONLY): 1st=${settings.groupPos1}, 2nd=${settings.groupPos2}, 3rd=${settings.groupPos3} | Grade A=${settings.groupGradeA}, Grade B=${settings.groupGradeB}`
      );
    } else {
      lines.push('Issued by the Festival Secretariat.');
      lines.push(`Please submit endorsed copies at the Control Desk, ${settings.venue}.`);
    }

    return lines.join('\n');
  };

  const handleDownload = (item: DownloadItem) => {
    if (item.fileUrl.startsWith('http://') || item.fileUrl.startsWith('https://') || item.fileUrl.startsWith('blob:')) {
      const a = document.createElement('a');
      a.href = item.fileUrl;
      a.download = item.fileName || `${item.title}.pdf`;
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      notify(`Downloading ${item.title}...`, 'success');
      return;
    }

    const content = buildGeneratedDocument(item);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = item.fileName || `${item.title.replace(/\s+/g, '_')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify(`Downloaded ${item.fileName}`, 'success');
  };

  const formatDate = (iso?: string) => {
    if (!iso) return 'Dec 2026';
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
      ? 'Dec 2026'
      : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  return (
    <div className="relative z-10 mx-auto max-w-[1380px] px-5 sm:px-8 pt-10 pb-20">
      <div className="border-b border-slate-200 pb-8">
        <p className="text-xs font-semibold text-cyan-700">Official Publications &amp; Forms</p>
        <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold text-slate-900">Downloads</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Access verified schedules, the competition rulebook, festival brochure, and lab/stage clearance forms.
        </p>
      </div>

      <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 w-fit shadow-xs">
          {DOWNLOAD_CATS.map((cat) => {
            const active = category === cat;
            return (
              <motion.button
                key={cat}
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => setCategory(cat)}
                className={`relative rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-white font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="downloads-cat-pill"
                    transition={SPRING_SNAPPY}
                    className="liquid-glass-pill-cyan absolute inset-0 rounded-md"
                  />
                )}
                <span className="relative z-10">{cat}</span>
              </motion.button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search documents..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none shadow-xs"
          />
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={`${category}-${query.trim()}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: MOTION_EASE }}
          className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-5"
        >
          {filtered.map((item, idx) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={VIEWPORT_ONCE}
              whileHover={{ y: -3, transition: { duration: 0.16, ease: MOTION_EASE } }}
              transition={{ duration: 0.28, delay: Math.min(idx * 0.04, 0.2), ease: MOTION_EASE }}
              className="rounded-xl border border-slate-200 bg-white/95 p-6 shadow-xs backdrop-blur-md flex flex-col justify-between gap-5 transition-shadow hover:shadow-md hover:shadow-slate-900/5"
            >
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="text-cyan-700 font-semibold">{item.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">{item.fileSize}</span>
                  <span aria-hidden="true">·</span>
                  <span>Uploaded {formatDate(item.createdAt)}</span>
                </div>
                <h2 className="mt-2 font-display text-xl font-bold text-slate-900">{item.title}</h2>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{item.description}</p>
              </div>

              <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-4">
                <div className="flex items-center gap-2 text-xs font-mono text-slate-500 truncate">
                  <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                  <span className="truncate">{item.fileName}</span>
                </div>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => handleDownload(item)}
                  className="inline-flex items-center gap-2 rounded-lg bg-cyan-700 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </motion.button>
              </div>
            </motion.div>
          ))}

          {filtered.length === 0 && (
            <div className="col-span-full rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500 shadow-xs">
              No downloadable documents match this filter.
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
