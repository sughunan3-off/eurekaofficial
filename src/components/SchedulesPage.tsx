import { useMemo, useState } from 'react';
import { CalendarDays, Clock, MapPin, Search, Tag } from 'lucide-react';
import { useFestival } from '../context/FestivalContext';
import { formatScheduleDateLong, formatTimeRange } from './AdminScheduleManager';
import type { ScheduleEntry } from '../types/festival';

export function SchedulesPage() {
  const { settings, schedules } = useFestival();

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

  return (
    <main className="relative z-10 mx-auto max-w-[1180px] px-4 sm:px-6 lg:px-8 pt-8 pb-24 space-y-8">
      {/* Page Header */}
      <header className="space-y-3 border-b border-slate-200 pb-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#DC1E1E]">
              {settings.dates} · {settings.venue}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
              Festival Programme Schedule
            </h1>
            <p className="text-sm text-slate-600 max-w-2xl">
              {settings.tagline} — Explore every ceremony, competition, and stage event arranged in strict chronological order.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-right shadow-xs">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Scheduled Events</p>
            <p className="font-mono-num text-2xl font-bold text-slate-900">{schedules.length}</p>
          </div>
        </div>

        {/* Day Selector Strip */}
        {uniqueDates.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSelectedDate('ALL')}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                selectedDate === 'ALL'
                  ? 'bg-[#DC1E1E] text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:border-red-300 hover:text-slate-950'
              }`}
            >
              All Days ({schedules.length})
            </button>
            {uniqueDates.map((d, idx) => {
              const count = schedules.filter((s) => s.date === d).length;
              const active = selectedDate === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDate(d)}
                  className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#DC1E1E] text-white shadow-xs'
                      : 'border border-slate-200 bg-white text-slate-700 hover:border-red-300 hover:text-slate-950'
                  }`}
                >
                  Day {String(idx + 1).padStart(2, '0')} · {d} ({count})
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Filter Bar */}
      <section className="rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-xs backdrop-blur-md">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search programme, stage, or note..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#DC1E1E] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              aria-label="Filter by category"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#DC1E1E] focus:bg-white focus:outline-none"
            >
              <option value="ALL">All Categories</option>
              {uniqueCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4">
            <select
              value={selectedStage}
              onChange={(e) => setSelectedStage(e.target.value)}
              aria-label="Filter by stage"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#DC1E1E] focus:bg-white focus:outline-none"
            >
              <option value="ALL">All Stages &amp; Venues</option>
              {uniqueStages.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Chronological Timeline List */}
      {totalMatched === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-14 text-center space-y-2 shadow-xs">
          <CalendarDays className="mx-auto h-9 w-9 text-slate-300" />
          <p className="font-display text-lg font-bold text-slate-900">No Matching Schedule Slots</p>
          <p className="text-sm text-slate-500">
            Try clearing your search or selecting another day or stage.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {filteredGrouped.map(([dateKey, items]) => {
            const globalDayIndex = Math.max(0, uniqueDates.indexOf(dateKey));
            return (
              <section
                key={dateKey}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
              >
                {/* Day Chapter Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-900 px-6 py-4 text-white">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#DC1E1E] font-mono-num text-xs font-bold text-white">
                      D{String(globalDayIndex + 1).padStart(2, '0')}
                    </span>
                    <div>
                      <h2 className="font-display text-base sm:text-lg font-bold tracking-tight">
                        {formatScheduleDateLong(dateKey)}
                      </h2>
                    </div>
                  </div>
                  <span className="font-mono-num text-xs text-slate-300">
                    {items.length} {items.length === 1 ? 'programme' : 'programmes'}
                  </span>
                </div>

                {/* Chronological Event Rows */}
                <div className="divide-y divide-slate-100">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 px-6 py-4 hover:bg-slate-50/70 transition-colors items-start"
                    >
                      {/* Time Column */}
                      <div className="md:col-span-3 flex items-center gap-2 font-mono-num text-xs sm:text-sm font-bold text-slate-900 pt-0.5">
                        <Clock className="h-4 w-4 text-[#DC1E1E] shrink-0" />
                        <span>{formatTimeRange(item.startTime, item.endTime)}</span>
                      </div>

                      {/* Programme Details */}
                      <div className="md:col-span-5 space-y-1">
                        <h3 className="font-display text-base font-bold text-slate-900 leading-snug">
                          {item.programName}
                        </h3>
                        {item.notes && <p className="text-xs text-slate-500 leading-relaxed">{item.notes}</p>}
                      </div>

                      {/* Category & Stage */}
                      <div className="md:col-span-4 flex flex-wrap md:flex-col md:items-end justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
                            <Tag className="h-3 w-3 text-slate-500" />
                            {item.category}
                          </span>
                          <span className="rounded-md border border-red-100 bg-red-50 px-2 py-0.5 font-medium text-red-700">
                            {item.itemType}
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
                          <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          {item.stage}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
}
