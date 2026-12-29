import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  Calendar,
  MapPin,
  Search,
  Users,
} from 'lucide-react';
import { useFestival } from '../context/FestivalContext';
import {
  computeIndividualStandings,
  computeTeamStandings,
} from '../lib/scoring';
import { AnimatedNumber, MOTION_EASE, SPRING_SNAPPY, VIEWPORT_ONCE } from './MotionPrimitives';
import type { PageView } from '../types/festival';

type ChampionDivisionTab = 'All' | 'Senior' | 'Junior';

interface PublicPortalProps {
  mode: 'home' | 'dashboard';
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

function formatShortDate(iso?: string): string {
  if (!iso) return 'Today';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Recent';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function PublicPortal({ mode, onNavigate, onOpenLogin }: PublicPortalProps) {
  const { settings, settingsLoaded, teams, candidates, programs, results } = useFestival();
  const [countdown, setCountdown] = useState<CountdownParts>(() => getCountdown(settings.eventStartIso));

  // Individual Champion Tracker filters (Overall, Senior, Junior)
  const [divisionTab, setDivisionTab] = useState<ChampionDivisionTab>('All');
  const [championSearch, setChampionSearch] = useState('');

  useEffect(() => {
    setCountdown(getCountdown(settings.eventStartIso));
    const timer = window.setInterval(() => {
      setCountdown(getCountdown(settings.eventStartIso));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [settings.eventStartIso]);

  const teamStandings = useMemo(
    () => computeTeamStandings(teams, candidates, results),
    [teams, candidates, results]
  );

  const individualStandings = useMemo(() => {
    const all = computeIndividualStandings(candidates, teams, results, 'overall', divisionTab);
    const q = championSearch.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (row) =>
        row.candidate.name.toLowerCase().includes(q) ||
        row.candidate.chestNumber.toLowerCase().includes(q) ||
        row.teamName.toLowerCase().includes(q)
    );
  }, [candidates, teams, results, divisionTab, championSearch]);

  return (
    <div className="relative z-10 mx-auto max-w-[1380px] px-5 sm:px-8 pb-20">
      {/* HERO SECTION (Home View) */}
      {mode === 'home' && (
        <section className="pt-8 pb-12 sm:pt-12 sm:pb-16">
          <div className="rounded-xl border border-slate-200 bg-white/95 p-7 sm:p-10 shadow-xs backdrop-blur-md">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              {/* Left Content Anchor */}
              <div className="lg:col-span-7 space-y-6">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-500">
                  <span className="inline-flex items-center gap-1.5 text-cyan-700 font-semibold">
                    <Calendar className="h-3.5 w-3.5" />
                    {settingsLoaded ? settings.dates : 'Loading...'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1.5 text-slate-600">
                    <MapPin className="h-3.5 w-3.5 text-amber-600" />
                    {settingsLoaded ? settings.venue : 'Loading...'}
                  </span>
                </div>

                <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.08] [text-wrap:balance]">
                  {settingsLoaded ? settings.festName : 'Loading...'}
                </h1>

                {settingsLoaded && settings.festivalTheme?.trim() && (
                  <div className="border-l-2 border-cyan-700 pl-3.5">
                    <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700">
                      Festival Theme
                    </span>
                    <p className="mt-0.5 font-display text-base sm:text-lg font-semibold text-slate-800 leading-snug">
                      {settings.festivalTheme.trim()}
                    </p>
                  </div>
                )}

                <p className="max-w-2xl text-base text-slate-600 leading-relaxed">
                  {settingsLoaded ? settings.tagline : 'Loading...'}
                </p>

                {/* Quick Actions */}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate('results')}
                    className="inline-flex items-center gap-2 rounded-lg bg-cyan-700 px-5 py-3 text-sm font-semibold text-white hover:bg-cyan-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                  >
                    <span>View Live Results</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenLogin}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:border-cyan-600/60 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Users className="h-4 w-4 text-cyan-700" />
                    <span>Team Login</span>
                  </button>
                </div>
              </div>

              {/* Right Live Countdown Panel */}
              <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-slate-50/80 p-6">
                <p className="text-xs font-semibold text-cyan-700">
                  {countdown.isLive ? 'Championship Proceedings Active' : 'Countdown to Opening Ceremony'}
                </p>
                <div className="mt-4 grid grid-cols-4 gap-3">
                  {[
                    { label: 'Days', value: countdown.days },
                    { label: 'Hours', value: countdown.hours },
                    { label: 'Minutes', value: countdown.minutes },
                    { label: 'Seconds', value: countdown.seconds },
                  ].map((unit) => (
                    <div
                      key={unit.label}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-3 text-center shadow-2xs"
                    >
                      <div className="font-mono-num text-2xl sm:text-3xl font-bold text-slate-900">
                        {unit.value}
                      </div>
                      <div className="mt-1 text-[11px] font-medium text-slate-500">{unit.label}</div>
                    </div>
                  ))}
                </div>
                <p className="mt-4 text-xs text-slate-500">
                  {countdown.isLive
                    ? 'Live events and adjudications are underway across all stages.'
                    : `Scheduled start: ${formatShortDate(settings.eventStartIso)}`}
                </p>
              </div>
            </div>
          </div>

          {/* 4-Column Full-Width Institutional Metric Strip */}
          <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Competing Teams', value: teams.length, detail: 'Active collegiate houses' },
              { label: 'Registered Candidates', value: candidates.length, detail: 'Assigned official chest IDs' },
              { label: 'Scheduled Programs', value: programs.length, detail: `${settings.categories.length} competition categories` },
              { label: 'Published Results', value: results.length, detail: `of ${programs.length} programs declared` },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-slate-200 bg-white/95 px-5 py-4 shadow-xs backdrop-blur-md"
              >
                <p className="text-xs text-slate-500">{stat.label}</p>
                <p className="mt-1.5 font-mono-num text-2xl sm:text-3xl font-bold text-slate-900">
                  {stat.value}
                </p>
                <p className="mt-1 text-xs text-slate-500">{stat.detail}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* LIVE TEAM DASHBOARD / LEADERBOARD */}
      <motion.section
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.1 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className={mode === 'dashboard' ? 'pt-10 pb-12' : 'py-10'}
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-semibold text-cyan-700">Real-Time Championship Standings</p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900">
              Live Team Leaderboard
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Combined points from Individual and Group programs, medals, and Grade A / B achievements.
            </p>
          </div>
          <div className="text-xs text-slate-500 font-mono-num">
            Individual: 1st {settings.individualPos1} · 2nd {settings.individualPos2} · 3rd {settings.individualPos3} / Group: 1st {settings.groupPos1} · 2nd {settings.groupPos2} · 3rd {settings.groupPos3}
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white/95 shadow-xs backdrop-blur-md">
          <table className="w-full min-w-[780px] text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                <th className="py-3.5 px-5 font-medium w-16">Rank</th>
                <th className="py-3.5 px-4 font-medium">Team</th>
                <th className="py-3.5 px-4 font-medium text-right">Individual Pts</th>
                <th className="py-3.5 px-4 font-medium text-right">Group Pts</th>
                <th className="py-3.5 px-4 font-medium text-center">1st / 2nd / 3rd</th>
                <th className="py-3.5 px-4 font-medium text-center">Grade A / B</th>
                <th className="py-3.5 px-5 font-medium text-right w-44">Total Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80">
              {teamStandings.map((row) => (
                <tr key={row.team.id} className="hover:bg-slate-50 transition-colors">
                  <td className="py-4 px-5">
                    <span
                      className={`font-mono-num text-base font-bold ${
                        row.rank === 1
                          ? 'text-amber-700'
                          : row.rank === 2
                          ? 'text-slate-700'
                          : row.rank === 3
                          ? 'text-orange-700'
                          : 'text-slate-400'
                      }`}
                    >
                      #{String(row.rank).padStart(2, '0')}
                    </span>
                  </td>
                  <td className="py-4 px-4">
                    <div className="flex items-center gap-3">
                      <span
                        className="h-7 w-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: row.team.accentColor }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-display text-base font-semibold text-slate-900">
                            {row.team.name}
                          </span>
                          <span className="font-mono-num text-xs text-slate-500">{row.team.code}</span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full max-w-[220px] rounded-full bg-slate-200 overflow-hidden">
                          <motion.div
                            initial={{ scaleX: 0 }}
                            whileInView={{ scaleX: Math.max(0, Math.min(1, row.progressPercent / 100)) }}
                            viewport={VIEWPORT_ONCE}
                            transition={{ duration: 0.65, ease: MOTION_EASE }}
                            style={{
                              transformOrigin: '0% 50%',
                              backgroundColor: row.team.accentColor,
                            }}
                            className="h-full w-full rounded-full"
                          />
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-4 px-4 text-right font-mono-num text-sm font-medium text-cyan-700">
                    {row.individualPoints}
                  </td>
                  <td className="py-4 px-4 text-right font-mono-num text-sm font-medium text-amber-700">
                    {row.groupPoints}
                  </td>
                  <td className="py-4 px-4 text-center font-mono-num text-sm text-slate-700">
                    <span className="text-amber-700 font-semibold">{row.goldCount}</span>
                    <span className="text-slate-300 mx-1">/</span>
                    <span className="text-slate-700">{row.silverCount}</span>
                    <span className="text-slate-300 mx-1">/</span>
                    <span className="text-orange-700">{row.bronzeCount}</span>
                  </td>
                  <td className="py-4 px-4 text-center font-mono-num text-sm text-slate-600">
                    <span className="text-emerald-700 font-semibold">{row.gradeACount}</span>
                    <span className="text-slate-300 mx-1">/</span>
                    <span>{row.gradeBCount}</span>
                  </td>
                  <td className="py-4 px-5 text-right">
                    <span className="font-mono-num text-xl font-bold text-slate-900">
                      <AnimatedNumber value={row.totalPoints} />
                    </span>
                    <span className="ml-1 text-xs text-slate-500">pts</span>
                  </td>
                </tr>
              ))}
              {teamStandings.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    No teams configured yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </motion.section>

      {/* INDIVIDUAL CHAMPION TRACKER (Kalaprathibha / Science Champion) */}
      <motion.section
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.1 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="py-10"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-5">
          <div>
            <p className="text-xs font-semibold text-amber-700">
              Individual Items Only · Group Points Excluded
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900">
              Individual Champion Tracker
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Overall, Senior, and Junior individual champion standings calculated strictly from Individual disciplines with tie-breaker tracking.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            {/* Division Segmented Tabs: Overall, Senior, Junior */}
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-1 shadow-xs w-fit">
              {(
                [
                  { id: 'All', label: 'Overall' },
                  { id: 'Senior', label: 'Senior' },
                  { id: 'Junior', label: 'Junior' },
                ] as { id: ChampionDivisionTab; label: string }[]
              ).map((tab) => {
                const active = divisionTab === tab.id;
                return (
                  <motion.button
                    key={tab.id}
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => setDivisionTab(tab.id)}
                    className={`relative rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'text-white font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="public-division-pill"
                        transition={SPRING_SNAPPY}
                        className="liquid-glass-pill-cyan absolute inset-0 rounded-md"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </motion.button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={championSearch}
                onChange={(e) => setChampionSearch(e.target.value)}
                placeholder="Search candidate, chest no., team..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none shadow-xs"
              />
            </div>
          </div>
        </div>

        {/* Top 3 Spotlight Strip */}
        <AnimatePresence mode="wait">
          {individualStandings.length > 0 && (
            <motion.div
              key={`${divisionTab}-${championSearch.trim()}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: MOTION_EASE }}
              className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5"
            >
              {individualStandings.slice(0, 3).map((leader, idx) => (
                <motion.div
                  key={leader.candidate.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, delay: idx * 0.05, ease: MOTION_EASE }}
                  whileHover={{ y: -3, transition: { duration: 0.16, ease: MOTION_EASE } }}
                  className="rounded-xl border border-slate-200 bg-white/95 p-5 shadow-xs backdrop-blur-md flex flex-col justify-between transition-shadow hover:shadow-md hover:shadow-slate-900/5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500">
                        Rank #{leader.rank} · {leader.candidate.section}
                      </p>
                      <h3 className="mt-1 font-display text-lg font-bold text-slate-900">
                        {leader.candidate.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        <span className="font-mono-num font-semibold text-cyan-700">{leader.candidate.chestNumber}</span>
                        <span className="mx-1.5">·</span>
                        <span>{leader.teamName}</span>
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono-num text-2xl font-bold text-amber-700">
                        <AnimatedNumber value={leader.totalIndividualPoints} />
                      </div>
                      <div className="text-xs text-slate-500">ind. pts</div>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 text-xs text-slate-600 font-mono-num">
                    <span className="inline-flex items-center gap-1.5">
                      <Award className="h-3.5 w-3.5 text-amber-600" />
                      {leader.firstPlaces} Firsts · {leader.gradeACount} Grade A
                    </span>
                    <span className="text-slate-500">{leader.eventCount} events</span>
                  </div>
                </motion.div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Full Individual Standings Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white/95 shadow-xs backdrop-blur-md">
          <table className="w-full min-w-[780px] text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                <th className="py-3.5 px-5 font-medium w-16">Rank</th>
                <th className="py-3.5 px-4 font-medium">Candidate</th>
                <th className="py-3.5 px-4 font-medium">Chest No.</th>
                <th className="py-3.5 px-4 font-medium">Team</th>
                <th className="py-3.5 px-4 font-medium text-center">Ind. Events</th>
                <th className="py-3.5 px-4 font-medium">Tie-Breaker Metrics</th>
                <th className="py-3.5 px-5 font-medium text-right">Individual Pts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80">
              {individualStandings.map((row) => (
                <tr key={row.candidate.id} className="hover:bg-slate-50 transition-colors">
                  <td className="py-3.5 px-5 font-mono-num text-sm font-bold text-slate-700">
                    #{row.rank}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-medium text-slate-900">{row.candidate.name}</div>
                    <div className="text-xs text-slate-500">{row.candidate.section} Section</div>
                  </td>
                  <td className="py-3.5 px-4 font-mono-num text-sm font-medium text-cyan-700">
                    {row.candidate.chestNumber}
                  </td>
                  <td className="py-3.5 px-4 text-sm text-slate-600">{row.teamName}</td>
                  <td className="py-3.5 px-4 text-center font-mono-num text-sm text-slate-700">
                    {row.eventCount}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600 font-mono-num">
                    <span className="text-amber-700 font-medium">{row.firstPlaces} Firsts</span>
                    <span className="mx-1.5 text-slate-300">·</span>
                    <span className="text-emerald-700 font-medium">{row.gradeACount} Grade A</span>
                    {row.isTied && (
                      <span className="ml-2 text-cyan-700 font-sans font-medium">
                        (Tie-breaker applied)
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono-num text-base font-bold text-slate-900">
                    {row.totalIndividualPoints}
                  </td>
                </tr>
              ))}
              {individualStandings.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    No Individual program results match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </motion.section>
    </div>
  );
}
