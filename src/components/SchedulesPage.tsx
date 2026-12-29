import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarDays, Clock, MapPin, Search, X } from 'lucide-react';
import { useFestival } from '../context/FestivalContext';
import { formatScheduleDateLong, formatTimeRange } from './AdminScheduleManager';
import { AnimatedNumber, MOTION_EASE, SPRING_SNAPPY } from './MotionPrimitives';
import type { ScheduleEntry } from '../types/festival';

export function SchedulesPage() {
  const { settings, settingsLoaded, schedules } = useFestival();

  const [selectedDate, setSelectedDate] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedStage, setSelectedStage] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const uniqueDates = useMemo(() => {
    const set = new Set<string>();
    for (const s of schedules) set.add(s.date);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [schedules]);

  const uniqueStages = useMemo(() => {
    const set = new Set<string>();
    for (const s of schedules) if (s.stage) set.add(s.stage);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [schedules]);

  const uniqueCategories = useMemo(() => {
    const set = new Set<string>();
    for (const s of schedules) if (s.category) set.add(s.category);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [schedules]);

  const filteredGrouped = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = schedules.filter((item) => {
      if (selectedDate !== 'ALL' && item.date !== selectedDate) return false;
      if (selectedCategory !== 'ALL' && item.category !== selectedCategory) return false;
      if (selectedStage !== 'ALL' && item.stage !== selectedStage) return false;
      if (q) {
        return (
          item.programName.toLowerCase().includes(q) ||
          item.stage.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.notes.toLowerCase().includes(q)
        );
      }
      return true;
    });

    const map = new Map<string, ScheduleEntry[]>();
    for (const entry of list) {
      const arr = map.get(entry.date) || [];
      arr.push(entry);
      map.set(entry.date, arr);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [schedules, selectedDate, selectedCategory, selectedStage, searchQuery]);

  const totalMatched = useMemo(
    () => filteredGrouped.reduce((acc, [, arr]) => acc + arr.length, 0),
    [filteredGrouped]
  );

  const hasActiveFilters =
    selectedDate !== 'ALL' ||
    selectedCategory !== 'ALL' ||
    selectedStage !== 'ALL' ||
    searchQuery.trim().length > 0;

  const clearFilters = () => {
    setSelectedDate('ALL');
    setSelectedCategory('ALL');
    setSelectedStage('ALL');
    setSearchQuery('');
  };

  return (
    <main className="relative z-10 mx-auto max-w-[1160px] px-5 sm:px-8 pt-10 pb-24 space-y-8">
      {/* Editorial Page Header */}
      <header className="space-y-6 border-b border-slate-200/90 pb-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#15803D]">
              {settingsLoaded ? `${settings.dates} · ${settings.venue}` : 'Loading...'}
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-950 [text-wrap:balance]">
              Programme Schedule
            </h1>
            <p className="text-sm sm:text-base text-slate-600 max-w-2xl leading-relaxed">
              Every ceremony, competition, and stage event arranged chronologically across campus venues.
            </p>
          </div>

          <div className="shrink-0 sm:text-right">
            <p className="text-xs font-medium text-slate-500">Scheduled Events</p>
            <p
              className={`mt-0.5 font-bold tracking-tight text-slate-950 ${
                settingsLoaded
                  ? 'font-mono-num text-3xl sm:text-4xl'
                  : 'font-display text-xl sm:text-2xl text-slate-400'
              }`}
            >
              {settingsLoaded ? <AnimatedNumber value={schedules.length} /> : 'Loading...'}
            </p>
          </div>
        </div>

        {/* Day Selector Tabs */}
        {uniqueDates.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setSelectedDate('ALL')}
              className={`relative rounded-full px-4 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedDate === 'ALL'
                  ? 'text-[#15803D]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
              }`}
            >
              {selectedDate === 'ALL' && (
                <motion.span
                  layoutId="schedule-day-pill"
                  transition={SPRING_SNAPPY}
                  className="liquid-glass-pill-green absolute inset-0 rounded-full"
                />
              )}
              <span className="relative z-10">All Days ({schedules.length})</span>
            </motion.button>
            {uniqueDates.map((d, idx) => {
              const count = schedules.filter((s) => s.date === d).length;
              const active = selectedDate === d;
              return (
                <motion.button
                  key={d}
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => setSelectedDate(d)}
                  className={`relative rounded-full px-4 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-[#15803D]'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="schedule-day-pill"
                      transition={SPRING_SNAPPY}
                      className="liquid-glass-pill-green absolute inset-0 rounded-full"
                    />
                  )}
                  <span className="relative z-10">
                    Day {String(idx + 1).padStart(2, '0')} · {d} ({count})
                  </span>
                </motion.button>
              );
            })}
          </div>
        )}
      </header>

      {/* Clean Search & Filter Bar */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-3.5 sm:p-4 shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search programme, stage, or note..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#15803D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              aria-label="Filter by category"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-[#15803D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
            >
              <option value="ALL">All Categories</option>
              {uniqueCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4 flex items-center gap-2">
            <select
              value={selectedStage}
              onChange={(e) => setSelectedStage(e.target.value)}
              aria-label="Filter by stage"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-[#15803D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
            >
              <option value="ALL">All Stages &amp; Venues</option>
              {uniqueStages.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                aria-label="Clear filters"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition-colors hover:border-emerald-300 hover:bg-[#E8F8EE] hover:text-[#15803D] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Chronological Day Chapters */}
      {!settingsLoaded ? (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-14 text-center text-sm font-medium text-slate-400 shadow-xs">
          Loading...
        </div>
      ) : totalMatched === 0 ? (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-14 text-center space-y-2.5 shadow-xs">
          <CalendarDays className="mx-auto h-9 w-9 text-slate-300" />
          <p className="font-display text-lg font-bold text-slate-900">No Matching Schedule Slots</p>
          <p className="text-sm text-slate-500">
            Try clearing your search or selecting another day or stage.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-2 inline-flex items-center rounded-full bg-[#E8F8EE] px-4 py-2 text-xs font-semibold text-[#15803D] hover:bg-emerald-100 transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <AnimatePresence mode="wait">
          <motion.div
            key={`${selectedDate}-${selectedCategory}-${selectedStage}-${searchQuery.trim()}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: MOTION_EASE }}
            className="space-y-8"
          >
            {filteredGrouped.map(([dateKey, items], groupIdx) => {
              const globalDayIndex = Math.max(0, uniqueDates.indexOf(dateKey));
              return (
                <motion.section
                  key={dateKey}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: groupIdx * 0.04, ease: MOTION_EASE }}
                  className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs"
                >
                  {/* Light Editorial Chapter Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-slate-50/70 px-6 py-4">
                    <div className="flex items-center gap-3.5">
                      <span className="inline-flex h-9 min-w-[44px] items-center justify-center rounded-xl bg-[#E8F8EE] px-2.5 font-mono-num text-xs font-bold text-[#15803D]">
                        D{String(globalDayIndex + 1).padStart(2, '0')}
                      </span>
                      <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-950">
                        {formatScheduleDateLong(dateKey)}
                      </h2>
                    </div>
                    <span className="font-mono-num text-xs font-medium text-slate-500">
                      {items.length} {items.length === 1 ? 'programme' : 'programmes'}
                    </span>
                  </div>

                  {/* Clean Unboxed Timetable Rows */}
                  <div className="divide-y divide-slate-100">
                    {items.map((item, rowIdx) => (
                      <motion.div
                        key={item.id}
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.22, delay: Math.min(rowIdx * 0.025, 0.2), ease: MOTION_EASE }}
                        className="grid grid-cols-1 md:grid-cols-12 gap-2.5 md:gap-4 px-6 py-4.5 transition-colors hover:bg-[#E8F8EE]/30 items-start"
                      >
                        {/* Time Column */}
                        <div className="md:col-span-3 flex items-center gap-2 font-mono-num text-xs sm:text-sm font-semibold text-slate-900 pt-0.5">
                          <Clock className="h-4 w-4 text-[#15803D] shrink-0" />
                          <span>{formatTimeRange(item.startTime, item.endTime)}</span>
                        </div>

                        {/* Programme Details */}
                        <div className="md:col-span-5 space-y-1">
                          <h3 className="font-display text-base font-bold text-slate-950 leading-snug">
                            {item.programName}
                          </h3>
                          {item.notes && (
                            <p className="text-xs text-slate-500 leading-relaxed">{item.notes}</p>
                          )}
                        </div>

                        {/* Quiet Unboxed Metadata & Stage */}
                        <div className="md:col-span-4 flex flex-wrap md:flex-col md:items-end justify-between gap-1.5 text-xs">
                          <div className="flex items-center gap-2 text-slate-600">
                            <span className="font-medium text-slate-800">{item.category}</span>
                            <span aria-hidden="true" className="text-slate-300">·</span>
                            <span className="font-medium text-[#15803D]">{item.itemType}</span>
                          </div>
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            <span>{item.stage}</span>
                          </span>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </motion.section>
              );
            })}
          </motion.div>
        </AnimatePresence>
      )}
    </main>
  );
}
