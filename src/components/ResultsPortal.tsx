import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft,
  Award,
  BookOpen,
  Calendar,
  Crown,
  Download,
  Hash,
  Layers,
  LayoutGrid,
  Loader2,
  MapPin,
  Medal,
  Printer,
  Search,
  Tag,
  Target,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react';
import { useFestival } from '../context/FestivalContext';
import { downloadProgrammeCertificatePdf } from '../lib/certificatePdf';
import {
  computeIndividualStandings,
  computeTeamStandings,
} from '../lib/scoring';
import { MOTION_EASE, SPRING_SNAPPY, TabPanelTransition } from './MotionPrimitives';
import type {
  ItemType,
  ProgramCategory,
} from '../types/festival';

type ResultsNavSection = 'leaderboard' | 'section-leaderboard' | 'programmes' | 'profiles';
type LeaderboardSubTab = 'teams' | 'individuals';
type IndividualDivision = 'All' | 'Senior' | 'Junior';

function getInitials(label: string): string {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'KP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function getPodiumBarMeta(rank: number): {
  label: string;
  barCls: string;
  hoverRingCls: string;
  hoverGlowCls: string;
  heightCls: string;
  delay: number;
  duration: number;
} {
  if (rank === 1) {
    return {
      label: '1st',
      barCls: 'bg-[#F5B000]',
      hoverRingCls: 'group-hover:border-amber-300 group-hover:ring-4 group-hover:ring-amber-200/60',
      hoverGlowCls: 'group-hover:shadow-xl group-hover:shadow-amber-500/35',
      heightCls: 'h-[128px] sm:h-[146px]',
      delay: 0.28,
      duration: 0.62,
    };
  }
  if (rank === 2) {
    return {
      label: '2nd',
      barCls: 'bg-[#C5CED8]',
      hoverRingCls: 'group-hover:border-slate-300 group-hover:ring-4 group-hover:ring-slate-200/70',
      hoverGlowCls: 'group-hover:shadow-xl group-hover:shadow-slate-400/40',
      heightCls: 'h-[98px] sm:h-[112px]',
      delay: 0.16,
      duration: 0.56,
    };
  }
  return {
    label: '3rd',
    barCls: 'bg-[#C46B30]',
    hoverRingCls: 'group-hover:border-orange-300 group-hover:ring-4 group-hover:ring-orange-200/60',
    hoverGlowCls: 'group-hover:shadow-xl group-hover:shadow-orange-700/35',
    heightCls: 'h-[78px] sm:h-[90px]',
    delay: 0.06,
    duration: 0.52,
  };
}

interface PodiumDisplayItem {
  id: string;
  rank: number;
  initials: string;
  name: string;
  subtitle: string;
  points: number;
  onClick?: () => void;
}

function OlympicPodium({ items }: { items: PodiumDisplayItem[] }) {
  return (
    <div className="flex items-end justify-center gap-3 sm:gap-5 pt-8 pb-2">
      {items.map((item) => {
        const isFirst = item.rank === 1;
        const bar = getPodiumBarMeta(item.rank);
        const content = (
          <div className="flex flex-col items-center w-[98px] sm:w-[126px]">
            {/* Avatar + Name + Code + Points (rises smoothly above bar) */}
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{
                delay: bar.delay + 0.12,
                duration: 0.44,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="flex flex-col items-center w-full transition-transform duration-300 ease-out group-hover:-translate-y-2"
            >
              <div
                className={`flex items-center justify-center rounded-full border border-slate-200/80 bg-white font-display font-extrabold text-slate-700 shadow-md shadow-slate-900/6 transition-all duration-300 ease-out group-hover:scale-105 group-hover:shadow-lg ${bar.hoverRingCls} ${
                  isFirst
                    ? 'h-16 w-16 sm:h-[72px] sm:w-[72px] text-lg sm:text-xl'
                    : 'h-14 w-14 sm:h-16 sm:w-16 text-base sm:text-lg'
                }`}
              >
                {item.initials}
              </div>

              <h3
                className={`mt-3 font-display font-bold text-slate-900 text-center leading-tight max-w-full truncate transition-colors duration-200 ${
                  isFirst ? 'text-sm sm:text-base' : 'text-sm sm:text-[15px]'
                } group-hover:text-[#DC1E1E]`}
                title={item.name}
              >
                {item.name}
              </h3>
              <p className="mt-0.5 text-[11px] font-medium text-slate-400 uppercase tracking-wide text-center max-w-full truncate">
                {item.subtitle}
              </p>
              <p className="mt-1 font-mono-num text-sm sm:text-[15px] font-bold text-[#DC1E1E] transition-transform duration-200 group-hover:scale-105">
                {item.points.toLocaleString()} pts
              </p>
            </motion.div>

            {/* Colored Podium Bar: outer motion.div handles open rise; inner div handles hover lift + sheen */}
            <motion.div
              initial={{ scaleY: 0, opacity: 0.45 }}
              animate={{ scaleY: 1, opacity: 1 }}
              transition={{
                delay: bar.delay,
                duration: bar.duration,
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{ transformOrigin: 'bottom' }}
              className="mt-2.5 w-full"
            >
              <div
                className={`relative overflow-hidden w-full rounded-t-xl flex items-start justify-center pt-2.5 sm:pt-3 text-white font-display font-bold text-sm sm:text-base shadow-xs origin-bottom transition-all duration-300 ease-out group-hover:scale-y-[1.06] group-hover:brightness-[1.05] ${bar.barCls} ${bar.hoverGlowCls} ${bar.heightCls}`}
              >
                {/* Soft diagonal sheen sweep on hover */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/30 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-full"
                />
                <motion.span
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    delay: bar.delay + 0.24,
                    duration: 0.3,
                    ease: 'easeOut',
                  }}
                  className="relative z-10 transition-transform duration-300 ease-out group-hover:scale-110"
                >
                  {bar.label}
                </motion.span>
              </div>
            </motion.div>
          </div>
        );

        return (
          <div key={item.id} className="flex flex-col items-center">
            {item.onClick ? (
              <button
                type="button"
                onClick={item.onClick}
                className="group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 rounded-2xl"
              >
                {content}
              </button>
            ) : (
              <div className="group cursor-default">{content}</div>
            )}
          </div>
        );
      })}
    </div>
  );
}

interface StandingsTableRow {
  id: string;
  rank: number;
  name: string;
  teamLabel: string;
  points: number;
  firsts: number;
  onClick?: () => void;
}

function StandingsTable({ rows }: { rows: StandingsTableRow[] }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-3 pl-5 pr-3 w-14">#</th>
              <th className="py-3 px-3">Name</th>
              <th className="py-3 px-3">Team</th>
              <th className="py-3 px-3 text-right w-24">Points</th>
              <th className="py-3 pl-3 pr-5 text-right w-20">1sts</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row, idx) => (
              <motion.tr
                key={row.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: Math.min(idx * 0.025, 0.25), ease: MOTION_EASE }}
                onClick={row.onClick}
                className={`transition-colors ${
                  row.onClick ? 'cursor-pointer hover:bg-red-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <td className="py-3.5 pl-5 pr-3 font-mono-num text-xs sm:text-sm text-slate-400">
                  {row.rank}
                </td>
                <td className="py-3.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                  {row.name}
                </td>
                <td className="py-3.5 px-3 text-slate-500 whitespace-nowrap">
                  {row.teamLabel}
                </td>
                <td className="py-3.5 px-3 text-right font-mono-num font-bold text-[#DC1E1E]">
                  {row.points.toLocaleString()}
                </td>
                <td className="py-3.5 pl-3 pr-5 text-right font-mono-num text-slate-700">
                  {row.firsts}
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ResultsPortal() {
  const { results, teams, candidates, programs, registrations, settings } = useFestival();

  // Left Sidebar Navigation (4 items matching reference screenshot)
  const [activeSection, setActiveSection] = useState<ResultsNavSection>('leaderboard');
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [selectedProgramResultId, setSelectedProgramResultId] = useState<string | null>(null);
  const [profileReturnSection, setProfileReturnSection] = useState<ResultsNavSection>('profiles');

  // Tab 1: Leaderboard sub-tabs
  const [leaderboardTab, setLeaderboardTab] = useState<LeaderboardSubTab>('teams');
  const [indivDivision, setIndivDivision] = useState<IndividualDivision>('All');

  // Tab 2: Section Leaderboard selected section & mode
  const [selectedSectionTab, setSelectedSectionTab] = useState<string>('Senior');
  const [sectionLeaderboardTab, setSectionLeaderboardTab] = useState<LeaderboardSubTab>('individuals');

  // Tab 3: Programmes filters
  const [categoryFilter, setCategoryFilter] = useState<ProgramCategory | 'All'>('All');
  const [programSectionFilter, setProgramSectionFilter] = useState<string>('All');
  const [venueFilter, setVenueFilter] = useState<string>('All');
  const [dateRangeFilter, setDateRangeFilter] = useState<string>('All');
  const [quickDayFilter, setQuickDayFilter] = useState<'All' | 'Today' | 'Tomorrow'>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Tab 4: Candidates lookup & filters
  const [candidateLookupMode, setCandidateLookupMode] = useState<'chest' | 'search'>('chest');
  const [chestLookupInput, setChestLookupInput] = useState('');
  const [chestLookupError, setChestLookupError] = useState('');
  const [profileSearch, setProfileSearch] = useState('');
  const [profileTeamFilter, setProfileTeamFilter] = useState<string>('All');
  const [profileSectionFilter, setProfileSectionFilter] = useState<string>('All');
  const [downloadingCertKey, setDownloadingCertKey] = useState<string | null>(null);
  const nameSearchInputRef = useRef<HTMLInputElement | null>(null);

  const handleChestLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const query = chestLookupInput.trim().toLowerCase();
    if (!query) {
      setChestLookupError('Please enter a chest number.');
      return;
    }
    const matched = candidates.find(
      (c) => c.chestNumber.trim().toLowerCase() === query
    );
    if (!matched) {
      setChestLookupError(`No candidate found with chest number "${chestLookupInput.trim()}".`);
      return;
    }
    setChestLookupError('');
    setChestLookupInput('');
    openCandidateProfile(matched.id, 'profiles');
  };

  const categoryTabs = useMemo(() => ['All', ...settings.categories], [settings.categories]);
  const sectionOptions = useMemo(
    () => (settings.sections.length > 0 ? settings.sections : ['Senior', 'Junior']),
    [settings.sections]
  );

  const venueOptions = useMemo(() => {
    const set = new Set<string>();
    for (const p of programs) {
      if (p.stage?.trim()) set.add(p.stage.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [programs]);

  const publishedDateOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of results) {
      if (r.updatedAt && /^\d{4}-\d{2}-\d{2}/.test(r.updatedAt)) {
        set.add(r.updatedAt.slice(0, 10));
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [results]);

  useEffect(() => {
    if (categoryFilter !== 'All' && !settings.categories.includes(categoryFilter)) {
      setCategoryFilter('All');
    }
  }, [settings.categories, categoryFilter]);

  useEffect(() => {
    if (!sectionOptions.includes(selectedSectionTab)) {
      setSelectedSectionTab(sectionOptions[0] || 'Senior');
    }
  }, [sectionOptions, selectedSectionTab]);

  // Standings computations
  const teamStandings = useMemo(
    () => computeTeamStandings(teams, candidates, results),
    [teams, candidates, results]
  );

  const individualStandings = useMemo(
    () => computeIndividualStandings(candidates, teams, results, 'overall', indivDivision),
    [candidates, teams, results, indivDivision]
  );

  const sectionStandings = useMemo(
    () => computeIndividualStandings(candidates, teams, results, 'overall', selectedSectionTab),
    [candidates, teams, results, selectedSectionTab]
  );

  const sectionTeamStandings = useMemo(() => {
    const targetSec = selectedSectionTab.trim().toLowerCase();
    const progMap = new Map(programs.map((p) => [p.id, p]));
    const candMap = new Map(candidates.map((c) => [c.id, c]));
    const sectionResults = results.filter((res) => {
      const progSec = progMap.get(res.programId)?.section;
      const resolvedSec = progSec && progSec.trim()
        ? progSec.trim()
        : (res.entries[0]?.candidateIds[0] ? candMap.get(res.entries[0].candidateIds[0])?.section : '') || '';
      return resolvedSec.trim().toLowerCase() === targetSec;
    });
    const sectionCandidates = candidates.filter(
      (c) => c.section.trim().toLowerCase() === targetSec
    );
    return computeTeamStandings(teams, sectionCandidates, sectionResults);
  }, [teams, candidates, programs, results, selectedSectionTab]);

  // Olympic Podium ordering: [2nd, 1st, 3rd]
  const podiumTeams = useMemo(() => {
    const top3 = teamStandings.slice(0, 3);
    if (top3.length < 2) return top3;
    if (top3.length === 2) return [top3[1], top3[0]];
    return [top3[1], top3[0], top3[2]];
  }, [teamStandings]);

  const otherTeams = useMemo(() => teamStandings.slice(3), [teamStandings]);

  const podiumIndividuals = useMemo(() => {
    const top3 = individualStandings.slice(0, 3);
    if (top3.length < 2) return top3;
    if (top3.length === 2) return [top3[1], top3[0]];
    return [top3[1], top3[0], top3[2]];
  }, [individualStandings]);

  const otherIndividuals = useMemo(() => individualStandings.slice(3), [individualStandings]);

  const podiumSection = useMemo(() => {
    const top3 = sectionStandings.slice(0, 3);
    if (top3.length < 2) return top3;
    if (top3.length === 2) return [top3[1], top3[0]];
    return [top3[1], top3[0], top3[2]];
  }, [sectionStandings]);

  const otherSectionStandings = useMemo(() => sectionStandings.slice(3), [sectionStandings]);

  const podiumSectionTeams = useMemo(() => {
    const top3 = sectionTeamStandings.slice(0, 3);
    if (top3.length < 2) return top3;
    if (top3.length === 2) return [top3[1], top3[0]];
    return [top3[1], top3[0], top3[2]];
  }, [sectionTeamStandings]);

  const otherSectionTeams = useMemo(() => sectionTeamStandings.slice(3), [sectionTeamStandings]);

  // Filtered Programmes enriched with stage, published date, podium winners, and participants
  const filteredProgramCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const programMap = new Map(programs.map((p) => [p.id, p]));
    const candMap = new Map(candidates.map((c) => [c.id, c]));

    const todayIso = new Date().toISOString().slice(0, 10);
    const tomorrowDt = new Date();
    tomorrowDt.setDate(tomorrowDt.getDate() + 1);
    const tomorrowIso = tomorrowDt.toISOString().slice(0, 10);

    return results
      .map((res) => {
        const prog = programMap.get(res.programId);
        const stage = prog?.stage || 'Main Stage';
        const scheduleTime = prog?.scheduleTime || '';
        const dateIso = res.updatedAt && /^\d{4}-\d{2}-\d{2}/.test(res.updatedAt) ? res.updatedAt.slice(0, 10) : '';

        // Collect all unique participant names/ids (from results + registrations)
        const participantList: { id: string; name: string; initials: string }[] = [];
        const seen = new Set<string>();

        const sortedEntries = [...res.entries].sort((a, b) => {
          const pa = a.position > 0 ? a.position : 99;
          const pb = b.position > 0 ? b.position : 99;
          return pa - pb || b.totalPoints - a.totalPoints;
        });

        for (const entry of sortedEntries) {
          entry.candidateIds.forEach((cid, i) => {
            if (seen.has(cid)) return;
            seen.add(cid);
            const name = entry.candidateNames[i] || candMap.get(cid)?.name || 'Participant';
            participantList.push({ id: cid, name, initials: getInitials(name) });
          });
        }

        for (const reg of registrations) {
          if (reg.programId !== res.programId) continue;
          for (const cid of reg.candidateIds) {
            if (seen.has(cid)) continue;
            seen.add(cid);
            const name = candMap.get(cid)?.name || 'Participant';
            participantList.push({ id: cid, name, initials: getInitials(name) });
          }
        }

        const firstEntry = sortedEntries.find((e) => e.position === 1) || sortedEntries[0];
        const secondEntry = sortedEntries.find((e) => e.position === 2) || (sortedEntries.length > 1 ? sortedEntries[1] : undefined);
        const thirdEntry = sortedEntries.find((e) => e.position === 3) || (sortedEntries.length > 2 ? sortedEntries[2] : undefined);

        const entryToWinner = (e: (typeof sortedEntries)[number] | undefined) =>
          e
            ? {
                candidateId: e.candidateIds[0] || '',
                name: e.candidateNames.join(', '),
                initials: getInitials(e.candidateNames[0] || e.teamName),
                teamName: e.teamName,
                points: e.totalPoints,
                grade: e.grade,
                position: e.position,
              }
            : null;

        return {
          result: res,
          section: prog?.section || 'General',
          stage,
          scheduleTime,
          dateIso,
          sortedEntries,
          winner1: entryToWinner(firstEntry),
          winner2: entryToWinner(secondEntry),
          winner3: entryToWinner(thirdEntry),
          participants: participantList,
        };
      })
      .filter((card) => {
        const { result: res, section, stage, scheduleTime, dateIso } = card;
        if (categoryFilter !== 'All' && res.category !== categoryFilter) return false;
        if (programSectionFilter !== 'All' && section !== programSectionFilter) return false;
        if (venueFilter !== 'All' && stage !== venueFilter) return false;
        if (dateRangeFilter !== 'All' && dateIso !== dateRangeFilter) return false;
        if (quickDayFilter === 'Today') {
          const matchesToday = dateIso === todayIso || /day\s*1/i.test(scheduleTime);
          if (!matchesToday) return false;
        }
        if (quickDayFilter === 'Tomorrow') {
          const matchesTomorrow = dateIso === tomorrowIso || /day\s*2/i.test(scheduleTime);
          if (!matchesTomorrow) return false;
        }
        if (!q) return true;
        if (res.programName.toLowerCase().includes(q)) return true;
        if (res.category.toLowerCase().includes(q)) return true;
        if (section.toLowerCase().includes(q)) return true;
        if (stage.toLowerCase().includes(q)) return true;
        return res.entries.some(
          (e) =>
            e.teamName.toLowerCase().includes(q) ||
            e.candidateNames.some((n) => n.toLowerCase().includes(q)) ||
            e.chestNumbers.some((c) => c.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => (b.result.updatedAt || '').localeCompare(a.result.updatedAt || ''));
  }, [results, programs, candidates, registrations, categoryFilter, programSectionFilter, venueFilter, dateRangeFilter, quickDayFilter, searchQuery]);

  const activeProgramCard = useMemo(
    () =>
      selectedProgramResultId
        ? filteredProgramCards.find((c) => c.result.id === selectedProgramResultId) ||
          (() => {
            const res = results.find((r) => r.id === selectedProgramResultId);
            if (!res) return null;
            const prog = programs.find((p) => p.id === res.programId);
            return {
              result: res,
              section: prog?.section || 'General',
              stage: prog?.stage || 'Main Stage',
              scheduleTime: prog?.scheduleTime || '',
              dateIso: res.updatedAt?.slice(0, 10) || '',
              sortedEntries: [...res.entries].sort((a, b) => (a.position || 99) - (b.position || 99)),
              winner1: null,
              winner2: null,
              winner3: null,
              participants: [],
            };
          })()
        : null,
    [selectedProgramResultId, filteredProgramCards, results, programs]
  );

  const formatPublishedDate = (iso?: string): string => {
    if (!iso) return settings.dates;
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return settings.dates;
    return dt.toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  };

  // Student Profiles enriched with earned individual & group honours, overall rank, and participations
  const allCandidateProfiles = useMemo(() => {
    const teamMap = new Map(teams.map((t) => [t.id, t]));
    const programMap = new Map(programs.map((p) => [p.id, p]));
    const indivMap = new Map(
      computeIndividualStandings(candidates, teams, results, 'overall', 'All').map((row) => [
        row.candidate.id,
        row,
      ])
    );

    interface ParticipationItem {
      programId: string;
      programName: string;
      category: string;
      itemType: ItemType;
      dateLabel: string;
      position: number;
      grade: string;
      points: number;
      isScored: boolean;
      resultPublished: boolean;
    }

    const resultByProgramId = new Map(results.map((r) => [r.programId, r]));
    const participationsByCandidate = new Map<string, ParticipationItem[]>();

    for (const res of results) {
      const dateStr =
        res.updatedAt && /^\d{4}-\d{2}-\d{2}/.test(res.updatedAt)
          ? res.updatedAt.slice(0, 10)
          : programMap.get(res.programId)?.scheduleTime || res.itemType;

      for (const entry of res.entries) {
        for (const cid of entry.candidateIds) {
          const list = participationsByCandidate.get(cid) || [];
          list.push({
            programId: res.programId,
            programName: res.programName,
            category: res.category,
            itemType: res.itemType,
            dateLabel: dateStr,
            position: entry.position,
            grade: entry.grade,
            points: entry.totalPoints,
            isScored: entry.totalPoints > 0,
            resultPublished: true,
          });
          participationsByCandidate.set(cid, list);
        }
      }
    }

    // Also include all registered programmes (published with no points, or awaiting results)
    for (const reg of registrations) {
      const publishedRes = resultByProgramId.get(reg.programId);
      const prog = programMap.get(reg.programId);
      if (!prog && !publishedRes) continue;
      const dateStr =
        publishedRes && publishedRes.updatedAt && /^\d{4}-\d{2}-\d{2}/.test(publishedRes.updatedAt)
          ? publishedRes.updatedAt.slice(0, 10)
          : prog?.scheduleTime || publishedRes?.itemType || prog?.itemType || '';

      for (const cid of reg.candidateIds) {
        const list = participationsByCandidate.get(cid) || [];
        if (list.some((item) => item.programId === reg.programId)) continue;
        list.push({
          programId: publishedRes?.programId || prog!.id,
          programName: publishedRes?.programName || prog!.name,
          category: publishedRes?.category || prog!.category,
          itemType: publishedRes?.itemType || prog!.itemType,
          dateLabel: dateStr,
          position: 0,
          grade: 'None',
          points: 0,
          isScored: false,
          resultPublished: Boolean(publishedRes),
        });
        participationsByCandidate.set(cid, list);
      }
    }

    const getSortBucket = (item: ParticipationItem): number => {
      if (item.resultPublished && item.points > 0) return 2;
      if (item.resultPublished) return 1;
      return 0;
    };

    const enriched = candidates.map((c) => {
      const team = teamMap.get(c.teamId);
      const standing = indivMap.get(c.id);
      const participations = (participationsByCandidate.get(c.id) || []).sort(
        (a, b) =>
          getSortBucket(b) - getSortBucket(a) ||
          b.points - a.points ||
          a.programName.localeCompare(b.programName)
      );
      const scored = participations.filter((p) => p.resultPublished && p.points > 0);
      const totalPoints = scored.reduce((sum, p) => sum + p.points, 0);
      const wins = scored.filter((p) => p.position === 1).length;
      const avgScore = scored.length > 0 ? Math.round(totalPoints / scored.length) : 0;

      return {
        candidate: c,
        teamName: team?.name || 'Unassigned',
        teamCode: team?.code || 'TM',
        teamAccent: team?.accentColor || '#DC1E1E',
        individualPoints: standing?.totalIndividualPoints || 0,
        totalPoints,
        avgScore,
        wins,
        eventCount: participations.length,
        firstPlaces: wins,
        gradeACount: standing?.gradeACount || 0,
        awards: scored,
        participations,
        overallRank: 0,
      };
    });

    enriched.sort(
      (a, b) =>
        b.totalPoints - a.totalPoints ||
        b.wins - a.wins ||
        b.individualPoints - a.individualPoints ||
        a.candidate.name.localeCompare(b.candidate.name)
    );

    enriched.forEach((item, index) => {
      item.overallRank = index + 1;
    });

    return enriched;
  }, [candidates, teams, results, programs, registrations]);

  const studentProfiles = useMemo(() => {
    const q = profileSearch.trim().toLowerCase();
    return allCandidateProfiles.filter((item) => {
      if (profileTeamFilter !== 'All' && item.candidate.teamId !== profileTeamFilter) return false;
      if (profileSectionFilter !== 'All' && item.candidate.section !== profileSectionFilter) return false;
      if (!q) return true;
      return (
        item.candidate.name.toLowerCase().includes(q) ||
        item.candidate.chestNumber.toLowerCase().includes(q) ||
        item.teamName.toLowerCase().includes(q)
      );
    });
  }, [allCandidateProfiles, profileSearch, profileTeamFilter, profileSectionFilter]);

  const activeCandidateProfile = useMemo(
    () => (selectedCandidateId ? allCandidateProfiles.find((p) => p.candidate.id === selectedCandidateId) || null : null),
    [allCandidateProfiles, selectedCandidateId]
  );

  const openCandidateProfile = (candidateId: string, fromSection: ResultsNavSection) => {
    setProfileReturnSection(fromSection);
    setSelectedCandidateId(candidateId);
    setActiveSection('profiles');
  };

  const positionLabel = (pos: number) => {
    if (pos === 1) return '1st Place';
    if (pos === 2) return '2nd Place';
    if (pos === 3) return '3rd Place';
    return 'Grade Award';
  };

  const sidebarItems: {
    id: ResultsNavSection;
    title: string;
    icon: typeof Trophy;
  }[] = [
    {
      id: 'leaderboard',
      title: 'Leaderboard',
      icon: Trophy,
    },
    {
      id: 'section-leaderboard',
      title: 'Section Leaderboard',
      icon: Award,
    },
    {
      id: 'programmes',
      title: 'Programmes',
      icon: LayoutGrid,
    },
    {
      id: 'profiles',
      title: 'Candidates',
      icon: Users,
    },
  ];

  return (
    <div className="relative z-10 mx-auto max-w-[1220px] px-4 sm:px-8 pt-8 pb-24">
      <div className="flex flex-col lg:flex-row gap-7 lg:gap-10 items-start">
        {/* LEFT SIDEBAR NAVIGATION (Minimal compact card matching reference screenshot) */}
        <aside className="no-print w-full lg:w-[228px] shrink-0 lg:sticky lg:top-24">
          <div className="rounded-2xl border border-slate-200/80 bg-white/95 p-2 shadow-sm shadow-slate-900/4 backdrop-blur-md">
            <nav aria-label="Results sections" className="grid grid-cols-2 lg:grid-cols-1 gap-1">
              {sidebarItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      setSelectedCandidateId(null);
                      setSelectedProgramResultId(null);
                      setActiveSection(item.id);
                    }}
                    className={`relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                      isActive
                        ? 'text-[#15803D] font-semibold'
                        : 'text-slate-600 font-medium hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="results-sidebar-pill"
                        transition={SPRING_SNAPPY}
                        className="liquid-glass-pill-green absolute inset-0 rounded-xl"
                      />
                    )}
                    <Icon
                      className={`relative z-10 h-[18px] w-[18px] shrink-0 ${
                        isActive ? 'text-[#15803D]' : 'text-slate-500'
                      }`}
                    />
                    <span className="relative z-10 truncate">{item.title}</span>
                  </motion.button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* RIGHT MAIN CONTENT AREA */}
        <main className="flex-1 min-w-0 w-full">
          <AnimatePresence mode="wait" initial={false}>
          {/* ========================================================= */}
          {/* VIEW 1: LEADERBOARD (Overall Leaderboard + Podium + Table) */}
          {/* ========================================================= */}
          {activeSection === 'leaderboard' && (
            <TabPanelTransition key="results-sec-leaderboard" className="space-y-8">
              {/* Top Row: Heading + Rounded Segmented Teams | Individuals Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-2">
                  <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900">
                    Overall Leaderboard
                  </h1>
                  {leaderboardTab === 'individuals' && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'All', label: 'Overall' },
                          { id: 'Senior', label: 'Senior' },
                          { id: 'Junior', label: 'Junior' },
                        ] as { id: IndividualDivision; label: string }[]
                      ).map((div) => (
                        <button
                          key={div.id}
                          type="button"
                          onClick={() => setIndivDivision(div.id)}
                          className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            indivDivision === div.id
                              ? 'bg-[#E8F8EE] text-[#15803D]'
                              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                          }`}
                        >
                          {div.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="inline-flex items-center rounded-full border border-slate-200/80 bg-slate-100/90 p-1">
                  {(
                    [
                      { id: 'teams', label: 'Teams' },
                      { id: 'individuals', label: 'Individuals' },
                    ] as { id: LeaderboardSubTab; label: string }[]
                  ).map((tab) => {
                    const active = leaderboardTab === tab.id;
                    return (
                      <motion.button
                        key={tab.id}
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => setLeaderboardTab(tab.id)}
                        className={`relative rounded-full px-4 py-1.5 text-xs sm:text-sm transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'text-[#15803D] font-semibold'
                            : 'text-slate-600 font-medium hover:text-slate-900'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="results-lb-toggle"
                            transition={SPRING_SNAPPY}
                            className="liquid-glass-pill-white absolute inset-0 rounded-full"
                          />
                        )}
                        <span className="relative z-10">{tab.label}</span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              {/* TEAMS SUB-TAB */}
              {leaderboardTab === 'teams' && (
                <div className="space-y-8">
                  {podiumTeams.length > 0 ? (
                    <OlympicPodium
                      key="overall-teams-podium"
                      items={podiumTeams.map((row) => ({
                        id: row.team.id,
                        rank: row.rank,
                        initials: getInitials(row.team.name),
                        name: row.team.name,
                        subtitle: row.team.code,
                        points: row.totalPoints,
                      }))}
                    />
                  ) : (
                    <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
                      No teams have been configured yet.
                    </div>
                  )}

                  {otherTeams.length > 0 && (
                    <StandingsTable
                      rows={otherTeams.map((row) => ({
                        id: row.team.id,
                        rank: row.rank,
                        name: row.team.name,
                        teamLabel: row.team.code,
                        points: row.totalPoints,
                        firsts: row.goldCount,
                      }))}
                    />
                  )}
                </div>
              )}

              {/* INDIVIDUALS SUB-TAB */}
              {leaderboardTab === 'individuals' && (
                <div className="space-y-8">
                  {podiumIndividuals.length > 0 ? (
                    <OlympicPodium
                      key={`overall-indiv-podium-${indivDivision}`}
                      items={podiumIndividuals.map((row) => ({
                        id: row.candidate.id,
                        rank: row.rank,
                        initials: getInitials(row.candidate.name),
                        name: row.candidate.name,
                        subtitle: row.teamName,
                        points: row.totalIndividualPoints,
                        onClick: () => openCandidateProfile(row.candidate.id, 'leaderboard'),
                      }))}
                    />
                  ) : (
                    <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
                      No individual points declared yet for this division.
                    </div>
                  )}

                  {otherIndividuals.length > 0 && (
                    <StandingsTable
                      rows={otherIndividuals.map((row) => ({
                        id: row.candidate.id,
                        rank: row.rank,
                        name: row.candidate.name,
                        teamLabel: row.teamName,
                        points: row.totalIndividualPoints,
                        firsts: row.firstPlaces,
                        onClick: () => openCandidateProfile(row.candidate.id, 'leaderboard'),
                      }))}
                    />
                  )}
                </div>
              )}
            </TabPanelTransition>
          )}

          {/* ========================================================= */}
          {/* VIEW 2: SECTION LEADERBOARD (Section-wise teams & toppers)*/}
          {/* ========================================================= */}
          {activeSection === 'section-leaderboard' && (
            <TabPanelTransition key="results-sec-section" className="space-y-8">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 pb-2">
                <div className="flex flex-wrap items-center gap-6">
                  {sectionOptions.map((sec) => {
                    const active = selectedSectionTab === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setSelectedSectionTab(sec)}
                        className={`relative pb-2.5 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          active ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {sec}
                        {active && (
                          <motion.span
                            layoutId="results-section-underline"
                            className="absolute inset-x-0 -bottom-[9px] h-[2.5px] rounded-full bg-[#15803D]"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="inline-flex items-center rounded-full border border-slate-200/80 bg-slate-100/90 p-1">
                  {(
                    [
                      { id: 'teams', label: 'Team' },
                      { id: 'individuals', label: 'Individual' },
                    ] as { id: LeaderboardSubTab; label: string }[]
                  ).map((mode) => {
                    const active = sectionLeaderboardTab === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setSectionLeaderboardTab(mode.id)}
                        className={`rounded-full px-4 py-1 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-white text-[#15803D] shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {sectionLeaderboardTab === 'teams' ? (
                <div className="space-y-8">
                  {podiumSectionTeams.length > 0 ? (
                    <OlympicPodium
                      key={`section-teams-podium-${selectedSectionTab}`}
                      items={podiumSectionTeams.map((row) => ({
                        id: `${selectedSectionTab}-${row.team.id}`,
                        rank: row.rank,
                        initials: getInitials(row.team.name),
                        name: row.team.name,
                        subtitle: row.team.code,
                        points: row.totalPoints,
                      }))}
                    />
                  ) : (
                    <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
                      No team results recorded in the {selectedSectionTab} section yet.
                    </div>
                  )}

                  {otherSectionTeams.length > 0 && (
                    <StandingsTable
                      rows={otherSectionTeams.map((row) => ({
                        id: `${selectedSectionTab}-${row.team.id}`,
                        rank: row.rank,
                        name: row.team.name,
                        teamLabel: row.team.code,
                        points: row.totalPoints,
                        firsts: row.goldCount,
                      }))}
                    />
                  )}
                </div>
              ) : (
                <div className="space-y-8">
                  {podiumSection.length > 0 ? (
                    <OlympicPodium
                      key={`section-indiv-podium-${selectedSectionTab}`}
                      items={podiumSection.map((row) => ({
                        id: row.candidate.id,
                        rank: row.rank,
                        initials: getInitials(row.candidate.name),
                        name: row.candidate.name,
                        subtitle: row.teamName,
                        points: row.totalIndividualPoints,
                        onClick: () => openCandidateProfile(row.candidate.id, 'section-leaderboard'),
                      }))}
                    />
                  ) : (
                    <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
                      No individual results recorded in the {selectedSectionTab} section yet.
                    </div>
                  )}

                  {otherSectionStandings.length > 0 && (
                    <StandingsTable
                      rows={otherSectionStandings.map((row) => ({
                        id: row.candidate.id,
                        rank: row.rank,
                        name: row.candidate.name,
                        teamLabel: row.teamName,
                        points: row.totalIndividualPoints,
                        firsts: row.firstPlaces,
                        onClick: () => openCandidateProfile(row.candidate.id, 'section-leaderboard'),
                      }))}
                    />
                  )}
                </div>
              )}
            </TabPanelTransition>
          )}

          {/* ========================================================= */}
          {/* VIEW 3: PROGRAMMES (Reference 3-col Podium Cards + Detail)*/}
          {/* ========================================================= */}
          {activeSection === 'programmes' && activeProgramCard ? (
            <motion.div
              key={activeProgramCard.result.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              {/* Back Header */}
              <div className="no-print flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <button
                    type="button"
                    aria-label="Back to programmes"
                    onClick={() => setSelectedProgramResultId(null)}
                    className="liquid-glass-soft flex h-10 w-10 shrink-0 items-center justify-center rounded-full border text-slate-700 hover:text-slate-900 cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className="min-w-0">
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 leading-tight truncate">
                      {activeProgramCard.result.programName}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                      {activeProgramCard.result.category} · {activeProgramCard.result.itemType} · {activeProgramCard.stage} · Results published:{' '}
                      {formatPublishedDate(activeProgramCard.result.updatedAt)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="liquid-glass-soft inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold text-slate-800 hover:text-[#15803D] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5 text-[#15803D]" />
                  <span>Print Result</span>
                </button>
              </div>

              {/* Full Results Table Card */}
              <article className="print-surface liquid-glass-panel overflow-hidden rounded-3xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/80 px-6 py-4">
                  <div>
                    <h3 className="font-display text-lg font-bold text-slate-900 print-text-dark">
                      Declared Winners &amp; Scores
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Click any participant to inspect their full Candidate Profile.
                    </p>
                  </div>
                  <span className="font-mono-num text-xs text-slate-500">
                    {activeProgramCard.sortedEntries.length === 0
                      ? 'No result declared'
                      : `${activeProgramCard.sortedEntries.length} scored ${
                          activeProgramCard.sortedEntries.length === 1 ? 'entry' : 'entries'
                        }`}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs text-slate-500">
                        <th className="py-3 px-6 font-medium">Rank</th>
                        <th className="py-3 px-3 font-medium">Participant(s)</th>
                        <th className="py-3 px-3 font-medium">Chest No.</th>
                        <th className="py-3 px-3 font-medium">Team</th>
                        <th className="py-3 px-3 font-medium">Grade</th>
                        <th className="py-3 px-6 font-medium text-right">Points</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 text-sm">
                      {activeProgramCard.sortedEntries.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 px-6 text-center">
                            <p className="font-display text-base font-bold text-slate-700">
                              No Result
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              No participant qualified for any position or grade.
                            </p>
                          </td>
                        </tr>
                      ) : (
                        activeProgramCard.sortedEntries.map((entry, idx) => (
                          <tr
                            key={`${activeProgramCard.result.id}-${entry.registrationId}-${idx}`}
                            className="hover:bg-slate-50/70"
                          >
                            <td className="py-3.5 px-6 font-semibold">
                              <span
                                className={
                                  entry.position === 1
                                    ? 'text-[#D99B00]'
                                    : entry.position === 2
                                    ? 'text-[#6E7F91]'
                                    : entry.position === 3
                                    ? 'text-[#C46B30]'
                                    : 'text-slate-500 font-normal'
                                }
                              >
                                {positionLabel(entry.position)}
                              </span>
                            </td>
                            <td className="py-3.5 px-3 font-medium text-slate-900">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                {entry.candidateNames.map((name, nIdx) => {
                                  const cid = entry.candidateIds[nIdx];
                                  return cid ? (
                                    <button
                                      key={cid}
                                      type="button"
                                      onClick={() => openCandidateProfile(cid, 'programmes')}
                                      className="font-semibold text-slate-900 hover:text-[#15803D] hover:underline cursor-pointer"
                                    >
                                      {name}
                                      {nIdx < entry.candidateNames.length - 1 ? ',' : ''}
                                    </button>
                                  ) : (
                                    <span key={`${name}-${nIdx}`}>{name}</span>
                                  );
                                })}
                              </div>
                            </td>
                            <td className="py-3.5 px-3 font-mono-num text-xs font-medium text-slate-600">
                              {entry.chestNumbers.join(', ')}
                            </td>
                            <td className="py-3.5 px-3 text-slate-600">{entry.teamName}</td>
                            <td className="py-3.5 px-3 font-mono-num text-xs">
                              <span
                                className={
                                  entry.grade === 'A'
                                    ? 'text-emerald-700 font-semibold'
                                    : entry.grade === 'B'
                                    ? 'text-sky-700 font-medium'
                                    : 'text-slate-400'
                                }
                              >
                                {entry.grade === 'None' ? '—' : `Grade ${entry.grade}`}
                              </span>
                            </td>
                            <td className="py-3.5 px-6 text-right font-mono-num text-xs sm:text-sm">
                              <span className="text-slate-400">
                                {entry.positionPoints} + {entry.gradePoints} ={' '}
                              </span>
                              <span className="font-bold text-[#DC1E1E]">{entry.totalPoints} pts</span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </article>
            </motion.div>
          ) : activeSection === 'programmes' ? (
            <TabPanelTransition key="results-sec-programmes" className="space-y-6">
              {/* Top Search & Filter Toolbar Card (Liquid Glass) */}
              <div className="no-print liquid-glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
                  {/* Search Events Input */}
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search events..."
                      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#15803D] focus:outline-none"
                    />
                  </div>

                  {/* Three Filter Select Controls: Date Range, Venue, Section */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                    <label className="relative flex items-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:border-slate-300 transition-colors">
                      <Calendar className="h-3.5 w-3.5 text-[#15803D] mr-2 shrink-0" />
                      <select
                        aria-label="Filter by date range"
                        value={dateRangeFilter}
                        onChange={(e) => {
                          setDateRangeFilter(e.target.value);
                          if (e.target.value !== 'All') setQuickDayFilter('All');
                        }}
                        className="bg-transparent pr-1 text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
                      >
                        <option value="All">Date Range</option>
                        {publishedDateOptions.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="relative flex items-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:border-slate-300 transition-colors">
                      <MapPin className="h-3.5 w-3.5 text-amber-500 mr-2 shrink-0" />
                      <select
                        aria-label="Filter by venue"
                        value={venueFilter}
                        onChange={(e) => setVenueFilter(e.target.value)}
                        className="bg-transparent pr-1 text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer max-w-[140px]"
                      >
                        <option value="All">Venue</option>
                        {venueOptions.map((v) => (
                          <option key={v} value={v}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="relative flex items-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:border-slate-300 transition-colors">
                      <Layers className="h-3.5 w-3.5 text-indigo-600 mr-2 shrink-0" />
                      <select
                        aria-label="Filter by section"
                        value={programSectionFilter}
                        onChange={(e) => setProgramSectionFilter(e.target.value)}
                        className="bg-transparent pr-1 text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
                      >
                        <option value="All">All Sections</option>
                        {sectionOptions.map((sec) => (
                          <option key={sec} value={sec}>
                            {sec}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="relative flex items-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:border-slate-300 transition-colors">
                      <Tag className="h-3.5 w-3.5 text-blue-600 mr-2 shrink-0" />
                      <select
                        aria-label="Filter by category"
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        className="bg-transparent pr-1 text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
                      >
                        <option value="All">Discipline</option>
                        {categoryTabs
                          .filter((c) => c !== 'All')
                          .map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                      </select>
                    </label>
                  </div>
                </div>

                {/* Row 2: All | Today | Tomorrow Liquid Glass Pills */}
                <div className="flex flex-wrap items-center gap-2">
                  {(['All', 'Today', 'Tomorrow'] as const).map((dayOpt) => {
                    const active = quickDayFilter === dayOpt;
                    return (
                      <motion.button
                        key={dayOpt}
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => {
                          setQuickDayFilter(dayOpt);
                          if (dayOpt !== 'All') setDateRangeFilter('All');
                        }}
                        className={`relative rounded-full px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'text-[#15803D]'
                            : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="results-prog-day-pill"
                            transition={SPRING_SNAPPY}
                            className="liquid-glass-pill-green absolute inset-0 rounded-full"
                          />
                        )}
                        <span className="relative z-10">{dayOpt}</span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              {/* 3-Column Programme Winner Cards Grid (Matches Reference Screenshot) */}
              {filteredProgramCards.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                  {filteredProgramCards.map((card) => {
                    const { result: res, winner1, winner2, winner3, participants } = card;
                    const isPrimaryCat = /science|tech|code|math|robot/i.test(res.category);
                    const miniColors = [
                      'bg-[#F5B000] text-white',
                      'bg-[#C5CED8] text-slate-800',
                      'bg-[#C46B30] text-white',
                      'bg-[#FDECEC] text-[#DC1E1E]',
                      'bg-slate-600 text-white',
                      'bg-slate-200 text-slate-700',
                    ];
                    const visibleMinis = participants.slice(0, 6);
                    const overflowCount = Math.max(0, participants.length - 6);

                    return (
                      <motion.button
                        key={res.id}
                        type="button"
                        onClick={() => setSelectedProgramResultId(res.id)}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                        className="liquid-glass-card group w-full text-left rounded-2xl p-5 flex flex-col justify-between gap-5 cursor-pointer"
                      >
                        {/* Card Top: Title + Section & Category Pills + Published Date */}
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-3">
                            <h3 className="font-display text-base font-bold text-slate-900 leading-snug line-clamp-2 group-hover:text-[#15803D] transition-colors">
                              {res.programName}
                            </h3>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <span
                                className={`rounded-lg px-2 py-1 text-[11px] font-semibold leading-none whitespace-nowrap ${
                                  card.section.toLowerCase() === 'junior'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : card.section.toLowerCase() === 'senior'
                                      ? 'bg-indigo-50 text-indigo-700'
                                      : 'bg-amber-50 text-amber-700'
                                }`}
                              >
                                {card.section}
                              </span>
                              <span
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold leading-none whitespace-nowrap ${
                                  isPrimaryCat
                                    ? 'bg-[#15803D] text-white'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {res.category}
                              </span>
                            </div>
                          </div>
                          <p className="text-xs text-slate-500">
                            Results published: {formatPublishedDate(res.updatedAt)}
                          </p>
                        </div>

                        {/* Center 3-Tile Winner Podium [2nd Silver, 1st Gold (Larger), 3rd Bronze] or No Result Banner */}
                        {res.entries.length === 0 ? (
                          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/80 px-4 py-4 text-center">
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                              No Result
                            </span>
                            <span className="mt-1 text-[11px] text-slate-500">
                              No participant qualified for any position or grade.
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center justify-center gap-3 py-1">
                            {winner2 ? (
                              <div
                                title={`2nd Place: ${winner2.name} (${winner2.points} pts)`}
                                className="liquid-glass-medal flex h-12 w-12 items-center justify-center rounded-xl bg-[#C5CED8] font-display text-sm font-bold text-white transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-105"
                              >
                                {winner2.initials}
                              </div>
                            ) : (
                              <div className="h-12 w-12 rounded-xl border border-dashed border-slate-200 bg-white/45" />
                            )}

                            {winner1 ? (
                              <div
                                title={`1st Place: ${winner1.name} (${winner1.points} pts)`}
                                className="liquid-glass-medal flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F5B000] font-display text-lg font-bold text-white transition-transform duration-200 group-hover:-translate-y-1 group-hover:scale-105"
                              >
                                {winner1.initials}
                              </div>
                            ) : (
                              <div className="h-16 w-16 rounded-2xl border border-dashed border-slate-200 bg-white/45" />
                            )}

                            {winner3 ? (
                              <div
                                title={`3rd Place: ${winner3.name} (${winner3.points} pts)`}
                                className="liquid-glass-medal flex h-12 w-12 items-center justify-center rounded-xl bg-[#C46B30] font-display text-sm font-bold text-white transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-105"
                              >
                                {winner3.initials}
                              </div>
                            ) : (
                              <div className="h-12 w-12 rounded-xl border border-dashed border-slate-200 bg-white/45" />
                            )}
                          </div>
                        )}

                        {/* Bottom Mini Participant Squares + Count */}
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <div className="flex items-center gap-1 flex-wrap">
                            {visibleMinis.map((p, idx) => (
                              <span
                                key={`${res.id}-mini-${p.id}-${idx}`}
                                title={p.name}
                                className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-[10px] font-bold leading-none ${
                                  miniColors[idx % miniColors.length]
                                }`}
                              >
                                {p.initials}
                              </span>
                            ))}
                            {overflowCount > 0 && (
                              <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-md bg-slate-100 px-1 text-[10px] font-semibold text-slate-600">
                                +{overflowCount}
                              </span>
                            )}
                          </div>

                          <span className="text-[11px] text-slate-500 leading-tight text-right shrink-0">
                            {participants.length} {participants.length === 1 ? 'participant' : 'participants'}
                          </span>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              ) : (
                <div className="liquid-glass-panel rounded-2xl p-12 text-center">
                  <p className="font-display text-base font-bold text-slate-900">No Matching Programmes</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Try clearing your search or switching Date Range, Venue, or Section filters.
                  </p>
                </div>
              )}
            </TabPanelTransition>
          ) : null}

          {/* ========================================================= */}
          {/* VIEW 4: STUDENT PROFILES & CANDIDATE PROFILE DETAIL       */}
          {/* ========================================================= */}
          {activeSection === 'profiles' && activeCandidateProfile ? (
            <motion.div
              key={activeCandidateProfile.candidate.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-8"
            >
              {/* Top Back Header */}
              <div className="flex items-center gap-3.5">
                <button
                  type="button"
                  aria-label="Back to participants"
                  onClick={() => {
                    setSelectedCandidateId(null);
                    setActiveSection(profileReturnSection);
                  }}
                  className="liquid-glass-soft flex h-10 w-10 shrink-0 items-center justify-center rounded-full border text-slate-700 hover:text-slate-900 cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 leading-tight">
                    Candidate Profile
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                    Detailed performance overview
                  </p>
                </div>
              </div>

              {/* Hero Candidate Summary Card (Liquid Glass) */}
              <div className="liquid-glass-panel rounded-3xl p-6 sm:p-8">
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-7">
                  {/* Left: Large Warm Gradient Initials Tile + Identity */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-6 min-w-0">
                    <div className="relative shrink-0 self-start sm:self-center">
                      <div className="flex h-36 w-36 sm:h-44 sm:w-44 items-center justify-center rounded-[26px] bg-gradient-to-br from-[#DC1E1E] via-[#EA580C] to-[#F59E0B] shadow-lg shadow-orange-500/25">
                        <span className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white select-none">
                          {getInitials(activeCandidateProfile.candidate.name)}
                        </span>
                      </div>
                      {(activeCandidateProfile.overallRank <= 3 || activeCandidateProfile.wins > 0) && (
                        <span
                          title={`Overall Rank #${activeCandidateProfile.overallRank}`}
                          className="absolute -top-2.5 -right-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-md shadow-slate-900/10 border border-amber-100"
                        >
                          <Crown className="h-5 w-5 text-amber-500" />
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 space-y-2">
                      <h3 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight break-words">
                        {activeCandidateProfile.candidate.name}
                      </h3>
                      <p className="text-sm sm:text-base text-slate-500">
                        {activeCandidateProfile.teamName}
                        <span className="mx-1.5">·</span>
                        {activeCandidateProfile.candidate.section}
                        <span className="mx-1.5">·</span>
                        <span className="font-mono-num font-medium text-slate-600">
                          {activeCandidateProfile.candidate.chestNumber}
                        </span>
                      </p>
                      <div className="pt-2">
                        <span className="inline-flex items-center rounded-full bg-[#FEE2E2] px-4 py-1.5 text-xs sm:text-sm font-semibold text-[#DC1E1E]">
                          Overall Rank #{activeCandidateProfile.overallRank}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: 2x2 Tinted Liquid Glass KPI Tiles */}
                  <div className="grid grid-cols-2 gap-3.5 w-full xl:w-[296px] shrink-0">
                    <div className="liquid-glass-kpi-rose flex flex-col items-center justify-center rounded-2xl px-4 py-4 text-center">
                      <Target className="h-5 w-5 text-[#DC1E1E]" />
                      <div className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
                        {activeCandidateProfile.totalPoints.toLocaleString()}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">Total Points</div>
                    </div>

                    <div className="liquid-glass-kpi-sky flex flex-col items-center justify-center rounded-2xl px-4 py-4 text-center">
                      <BookOpen className="h-5 w-5 text-blue-600" />
                      <div className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
                        {activeCandidateProfile.participations.length}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">Programmes</div>
                    </div>

                    <div className="liquid-glass-kpi-amber flex flex-col items-center justify-center rounded-2xl px-4 py-4 text-center">
                      <TrendingUp className="h-5 w-5 text-amber-600" />
                      <div className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
                        {activeCandidateProfile.avgScore.toLocaleString()}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">Avg Score</div>
                    </div>

                    <div className="liquid-glass-kpi-yellow flex flex-col items-center justify-center rounded-2xl px-4 py-4 text-center">
                      <Crown className="h-5 w-5 text-amber-500" />
                      <div className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
                        {activeCandidateProfile.wins}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">Wins</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Programmes Participated Section */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <BookOpen className="h-5 w-5 text-[#DC1E1E]" />
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      Programmes Participated
                    </h3>
                  </div>
                  {activeCandidateProfile.participations.some(
                    (p) => p.resultPublished && p.points > 0
                  ) && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                      <Download className="h-3.5 w-3.5 text-[#DC1E1E]" />
                      Hover a scored programme to download its certificate
                    </span>
                  )}
                </div>

                {activeCandidateProfile.participations.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {activeCandidateProfile.participations.map((item, idx) => {
                      const certKey = `${activeCandidateProfile.candidate.id}-${item.programId}-${idx}`;
                      const isDownloading = downloadingCertKey === certKey;
                      const canDownloadCert = item.resultPublished && item.points > 0;

                      const handleDownloadCertificate = async () => {
                        if (!canDownloadCert || downloadingCertKey) return;
                        setDownloadingCertKey(certKey);
                        try {
                          await downloadProgrammeCertificatePdf({
                            festName: settings.certFestName?.trim() || settings.festName,
                            festMotto: settings.certMotto?.trim() || settings.tagline,
                            festLogoUrl: settings.certLogoUrl?.trim() || settings.logoUrl,
                            festDates: settings.certDates?.trim() || settings.dates,
                            festVenue: settings.certVenue?.trim() || settings.venue,
                            certTitle: settings.certTitle?.trim() || 'CERTIFICATE OF MERIT',
                            certOrganizer: settings.certOrganizer?.trim() || '',
                            sealText: settings.certSealText?.trim() || '',
                            signatureLabel:
                              settings.certSignatureLabel?.trim() || 'Controller of the Fest',
                            candidateName: activeCandidateProfile.candidate.name,
                            chestNumber: activeCandidateProfile.candidate.chestNumber,
                            teamName: activeCandidateProfile.teamName,
                            section: activeCandidateProfile.candidate.section,
                            programName: item.programName,
                            category: item.category,
                            position: item.position,
                            grade: item.grade,
                            points: item.points,
                            dateLabel: item.dateLabel,
                          });
                        } finally {
                          setDownloadingCertKey(null);
                        }
                      };

                      return (
                        <div
                          key={certKey}
                          className={`group liquid-glass-panel relative overflow-hidden flex items-center justify-between gap-4 rounded-2xl px-5 py-4 transition-all duration-200 ${
                            canDownloadCert
                              ? 'hover:shadow-md hover:-translate-y-0.5'
                              : ''
                          }`}
                        >
                          <div className="min-w-0">
                            <h4
                              className={`font-display text-sm sm:text-base font-bold text-slate-900 truncate transition-colors ${
                                canDownloadCert ? 'group-hover:text-[#DC1E1E]' : ''
                              }`}
                            >
                              {item.programName}
                            </h4>
                            <p className="mt-1 text-xs text-slate-500 truncate">
                              {item.category}
                              <span className="mx-1.5">•</span>
                              {item.dateLabel}
                            </p>
                          </div>

                          <div className="flex items-center gap-4 shrink-0">
                            {canDownloadCert ? (
                              <>
                                {/* Rank & Grade Mini Column */}
                                <div className="flex flex-col items-center gap-1.5 min-w-[44px]">
                                  {item.position === 1 ? (
                                    <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-900">
                                      <Crown className="h-3.5 w-3.5 text-amber-500" />
                                      #1
                                    </span>
                                  ) : item.position === 2 ? (
                                    <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-700">
                                      <Medal className="h-3.5 w-3.5 text-slate-400" />
                                      #2
                                    </span>
                                  ) : item.position === 3 ? (
                                    <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-700">
                                      <Medal className="h-3.5 w-3.5 text-orange-500" />
                                      #3
                                    </span>
                                  ) : (
                                    <span className="text-[11px] font-medium text-slate-500">
                                      Scored
                                    </span>
                                  )}

                                  {item.grade !== 'None' && (
                                    <span
                                      className={`inline-flex items-center justify-center rounded-md border px-2 py-0.5 text-[11px] font-bold leading-none ${
                                        item.grade === 'A'
                                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                          : item.grade === 'B'
                                          ? 'border-sky-200 bg-sky-50 text-sky-700'
                                          : 'border-amber-200 bg-amber-50 text-amber-700'
                                      }`}
                                    >
                                      {item.grade}
                                    </span>
                                  )}
                                </div>

                                {/* Points Mini Column */}
                                <div className="text-right min-w-[48px]">
                                  <div className="font-mono-num text-base sm:text-lg font-bold text-[#DC1E1E] leading-tight">
                                    {item.points}
                                  </div>
                                  <div className="text-[11px] text-slate-400">points</div>
                                </div>
                              </>
                            ) : item.resultPublished ? (
                              <div className="text-right min-w-[72px]">
                                <div className="text-xs sm:text-sm font-semibold text-slate-500">
                                  No points
                                </div>
                                <div className="text-[11px] text-slate-400">published</div>
                              </div>
                            ) : (
                              <div className="text-right min-w-[72px]">
                                <div className="font-mono-num text-sm font-semibold text-slate-400 leading-tight">
                                  —
                                </div>
                                <div className="text-[11px] text-slate-400">pending</div>
                              </div>
                            )}
                          </div>

                          {/* Hover-Revealed Download Button (Only when points are earned) */}
                          {canDownloadCert && (
                            <div
                              className={`absolute inset-0 flex items-center justify-center bg-white/82 backdrop-blur-[2px] transition-all duration-200 ${
                                isDownloading
                                  ? 'opacity-100 pointer-events-auto'
                                  : 'opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto'
                              }`}
                            >
                              <button
                                type="button"
                                disabled={isDownloading}
                                aria-label={`Download Certificate of Merit for ${item.programName}`}
                                onClick={handleDownloadCertificate}
                                className="liquid-glass-green inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold text-white cursor-pointer disabled:opacity-70 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
                              >
                                {isDownloading ? (
                                  <>
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    Preparing...
                                  </>
                                ) : (
                                  <>
                                    <Download className="h-4 w-4" />
                                    Download
                                  </>
                                )}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="liquid-glass-panel rounded-2xl p-10 text-center text-sm text-slate-500">
                    No programme results or registrations recorded for this candidate yet.
                  </div>
                )}
              </div>
            </motion.div>
          ) : activeSection === 'profiles' ? (
            <TabPanelTransition key="results-sec-profiles" className="space-y-7">
              {/* Top Header with Segmented Mode Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                    Candidates
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {candidateLookupMode === 'chest'
                      ? 'Look up any participant instantly by chest number.'
                      : `Showing ${studentProfiles.length} of ${candidates.length} registered participants.`}
                  </p>
                </div>

                <div className="liquid-glass-track inline-flex items-center rounded-full p-1">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => {
                      setCandidateLookupMode('chest');
                      setChestLookupError('');
                    }}
                    className={`relative inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs sm:text-sm transition-colors whitespace-nowrap cursor-pointer ${
                      candidateLookupMode === 'chest'
                        ? 'text-[#15803D] font-semibold'
                        : 'text-slate-600 font-medium hover:text-slate-900'
                    }`}
                  >
                    {candidateLookupMode === 'chest' && (
                      <motion.span
                        layoutId="results-candidate-mode-pill"
                        transition={SPRING_SNAPPY}
                        className="liquid-glass-pill-green absolute inset-0 rounded-full"
                      />
                    )}
                    <Hash className="relative z-10 h-3.5 w-3.5" />
                    <span className="relative z-10">Chest No.</span>
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => {
                      setCandidateLookupMode('search');
                      setChestLookupError('');
                      setTimeout(() => nameSearchInputRef.current?.focus(), 40);
                    }}
                    className={`relative inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs sm:text-sm transition-colors whitespace-nowrap cursor-pointer ${
                      candidateLookupMode === 'search'
                        ? 'text-[#15803D] font-semibold'
                        : 'text-slate-600 font-medium hover:text-slate-900'
                    }`}
                  >
                    {candidateLookupMode === 'search' && (
                      <motion.span
                        layoutId="results-candidate-mode-pill"
                        transition={SPRING_SNAPPY}
                        className="liquid-glass-pill-green absolute inset-0 rounded-full"
                      />
                    )}
                    <Search className="relative z-10 h-3.5 w-3.5" />
                    <span className="relative z-10">Search Name</span>
                  </motion.button>
                </div>
              </div>

              {candidateLookupMode === 'chest' ? (
                <motion.div
                  key="candidate-chest-lookup"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  className="liquid-glass-panel mx-auto max-w-xl overflow-hidden rounded-3xl"
                >
                  {/* Subtle Podium-Palette Accent Bar */}
                  <div className="h-1.5 w-full bg-gradient-to-r from-[#C5CED8] via-[#F5B000] to-[#C46B30]" />

                  <div className="p-7 sm:p-10 text-center">
                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#E8F8EE] text-[#15803D] ring-4 ring-emerald-50/70">
                      <Hash className="h-7 w-7" />
                    </div>
                    <h3 className="mt-5 font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                      Open Candidate Profile
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-500 max-w-sm mx-auto">
                      Enter a chest number to inspect points, rankings, programme entries, and merit certificates.
                    </p>

                    <form onSubmit={handleChestLookup} className="mt-7 space-y-3">
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-2xl sm:rounded-full border border-slate-200 bg-slate-50/70 p-1.5 focus-within:border-[#15803D] focus-within:bg-white focus-within:ring-4 focus-within:ring-emerald-100/70 transition-all">
                        <input
                          type="text"
                          autoFocus
                          value={chestLookupInput}
                          onChange={(e) => {
                            setChestLookupInput(e.target.value);
                            if (chestLookupError) setChestLookupError('');
                          }}
                          placeholder="Chest number (e.g. 113)"
                          aria-label="Chest number"
                          className="flex-1 bg-transparent px-4 py-2.5 text-center sm:text-left font-mono-num text-base font-bold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="liquid-glass-green inline-flex items-center justify-center gap-2 rounded-xl sm:rounded-full px-6 py-2.5 text-sm font-semibold text-white whitespace-nowrap cursor-pointer"
                        >
                          <span>View Profile</span>
                        </button>
                      </div>

                      {chestLookupError && (
                        <div className="rounded-xl border border-red-200 bg-red-50/90 px-4 py-2.5 text-xs font-medium text-red-700">
                          {chestLookupError}{' '}
                          <button
                            type="button"
                            onClick={() => {
                              setCandidateLookupMode('search');
                              setChestLookupError('');
                              setTimeout(() => nameSearchInputRef.current?.focus(), 40);
                            }}
                            className="underline font-semibold hover:text-red-900 cursor-pointer"
                          >
                            Search by name instead
                          </button>
                        </div>
                      )}
                    </form>

                    <div className="mt-7 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-slate-100 pt-5 text-xs text-slate-500">
                      <span>
                        <strong className="font-mono-num font-bold text-slate-900">{candidates.length}</strong>{' '}
                        {candidates.length === 1 ? 'Candidate' : 'Candidates'}
                      </span>
                      <span className="h-1 w-1 rounded-full bg-slate-300" />
                      <span>
                        <strong className="font-mono-num font-bold text-slate-900">{teams.length}</strong>{' '}
                        {teams.length === 1 ? 'Team' : 'Teams'}
                      </span>
                      <span className="h-1 w-1 rounded-full bg-slate-300" />
                      <button
                        type="button"
                        onClick={() => {
                          setCandidateLookupMode('search');
                          setChestLookupError('');
                          setTimeout(() => nameSearchInputRef.current?.focus(), 40);
                        }}
                        className="font-semibold text-[#15803D] hover:underline cursor-pointer"
                      >
                        Browse all by name
                      </button>
                    </div>
                  </div>
                </motion.div>
              ) : (
                <>
                  {/* Unified Filter Bar (Liquid Glass) */}
                  <div className="liquid-glass-panel rounded-2xl p-3.5">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                      <div className="md:col-span-6 relative">
                        <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          ref={nameSearchInputRef}
                          type="text"
                          value={profileSearch}
                          onChange={(e) => setProfileSearch(e.target.value)}
                          placeholder="Search name, chest number, or team..."
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#15803D] focus:bg-white focus:outline-none transition-colors"
                        />
                      </div>
                      <div className="md:col-span-3">
                        <select
                          aria-label="Filter profiles by team"
                          value={profileTeamFilter}
                          onChange={(e) => setProfileTeamFilter(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-medium text-slate-700 focus:border-[#15803D] focus:bg-white focus:outline-none transition-colors"
                        >
                          <option value="All">All Teams</option>
                          {teams.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="md:col-span-3">
                        <select
                          aria-label="Filter profiles by section"
                          value={profileSectionFilter}
                          onChange={(e) => setProfileSectionFilter(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-medium text-slate-700 focus:border-[#15803D] focus:bg-white focus:outline-none transition-colors"
                        >
                          <option value="All">All Sections</option>
                          {sectionOptions.map((sec) => (
                            <option key={sec} value={sec}>
                              {sec}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Redesigned Candidate Roster Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {studentProfiles.map((profile) => {
                      const rank = profile.overallRank;
                      const isTop3 = rank > 0 && rank <= 3 && profile.totalPoints > 0;
                      const avatarClass =
                        rank === 1 && profile.totalPoints > 0
                          ? 'bg-[#FFF8E1] text-[#B88200] ring-2 ring-[#F5B000]/60'
                          : rank === 2 && profile.totalPoints > 0
                            ? 'bg-slate-100 text-slate-600 ring-2 ring-[#C5CED8]'
                            : rank === 3 && profile.totalPoints > 0
                              ? 'bg-orange-50 text-[#A85622] ring-2 ring-[#C46B30]/60'
                              : 'bg-[#E8F8EE] text-[#15803D] ring-1 ring-emerald-100';

                      return (
                        <button
                          key={profile.candidate.id}
                          type="button"
                          onClick={() => openCandidateProfile(profile.candidate.id, 'profiles')}
                          className="liquid-glass-card group w-full text-left rounded-2xl px-5 py-4 flex flex-col justify-between gap-3.5 cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3.5 min-w-0">
                              <div
                                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full font-display text-sm font-bold transition-transform duration-200 group-hover:scale-105 ${avatarClass}`}
                              >
                                {getInitials(profile.candidate.name)}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 min-w-0">
                                  <h3 className="font-display text-[15px] font-bold text-slate-900 truncate group-hover:text-[#15803D] transition-colors">
                                    {profile.candidate.name}
                                  </h3>
                                  {isTop3 && (
                                    <span
                                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold leading-none ${
                                        rank === 1
                                          ? 'bg-[#F5B000] text-white'
                                          : rank === 2
                                            ? 'bg-[#C5CED8] text-slate-800'
                                            : 'bg-[#C46B30] text-white'
                                      }`}
                                    >
                                      #{rank}
                                    </span>
                                  )}
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono-num text-[11px] font-semibold text-slate-700">
                                    {profile.candidate.chestNumber}
                                  </span>
                                  <span className="font-medium text-slate-600 truncate">
                                    {profile.teamName}
                                  </span>
                                  <span className="text-slate-300">•</span>
                                  <span>{profile.candidate.section}</span>
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0 pl-2">
                              <div className="font-mono-num text-xl font-bold leading-none text-[#DC1E1E]">
                                {profile.totalPoints}
                              </div>
                              <div className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                                pts {!isTop3 && profile.totalPoints > 0 ? `· #${rank}` : ''}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                            {profile.awards.length > 0 ? (
                              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                {profile.awards.slice(0, 2).map((aw, idx) => (
                                  <span
                                    key={`${profile.candidate.id}-aw-${idx}`}
                                    className="inline-flex items-center gap-1 rounded-full bg-slate-50 border border-slate-200/80 px-2.5 py-0.5 text-[11px] text-slate-700 max-w-[200px]"
                                  >
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                                        aw.position === 1
                                          ? 'bg-[#F5B000]'
                                          : aw.position === 2
                                            ? 'bg-[#94A3B8]'
                                            : aw.position === 3
                                              ? 'bg-[#C46B30]'
                                              : 'bg-emerald-500'
                                      }`}
                                    />
                                    <span className="truncate font-medium">{aw.programName}</span>
                                  </span>
                                ))}
                                {profile.awards.length > 2 && (
                                  <span className="text-[11px] font-medium text-slate-400">
                                    +{profile.awards.length - 2} more
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">
                                {profile.participations.length > 0
                                  ? `${profile.participations.length} participated ${
                                      profile.participations.length === 1 ? 'programme' : 'programmes'
                                    }`
                                  : 'No scored results yet'}
                              </span>
                            )}
                            <span className="text-[11px] font-semibold text-slate-400 group-hover:text-[#15803D] transition-colors shrink-0">
                              View →
                            </span>
                          </div>
                        </button>
                      );
                    })}

                    {studentProfiles.length === 0 && (
                      <div className="col-span-full rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
                        No candidates match your current search or filters.
                      </div>
                    )}
                  </div>
                </>
              )}
            </TabPanelTransition>
          ) : null}
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
