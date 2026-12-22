import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  Crown,
  Download,
  Layers,
  Loader2,
  MapPin,
  Medal,
  Printer,
  Search,
  Star,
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
import type {
  IndividualStanding,
  ItemType,
  ProgramCategory,
  TeamStanding,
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

function rankBadgeStyle(rank: number): { label: string; cls: string } {
  if (rank === 1) {
    return {
      label: '1st',
      cls: 'bg-amber-400 text-slate-950 shadow-sm shadow-amber-500/30',
    };
  }
  if (rank === 2) {
    return {
      label: '2nd',
      cls: 'bg-slate-300 text-slate-900 shadow-sm',
    };
  }
  return {
    label: '3rd',
    cls: 'bg-orange-500 text-white shadow-sm shadow-orange-500/25',
  };
}

function TeamAvatar({ code, accentColor, size = 'md' }: { code: string; accentColor: string; size?: 'sm' | 'md' | 'lg' }) {
  const dims =
    size === 'lg'
      ? 'h-16 w-16 sm:h-[72px] sm:w-[72px] rounded-2xl text-lg'
      : size === 'sm'
      ? 'h-12 w-12 rounded-xl text-sm'
      : 'h-14 w-14 sm:h-16 sm:w-16 rounded-2xl text-base';

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden font-display font-extrabold tracking-wider text-white shadow-inner ${dims}`}
      style={{
        background: `linear-gradient(135deg, ${accentColor} 0%, #0F172A 125%)`,
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-3 -top-3 h-10 w-10 rounded-full bg-white/20 blur-md"
      />
      <span className="relative z-10">{code.slice(0, 3).toUpperCase()}</span>
    </div>
  );
}

function PodiumTeamCard({ row, isFirst }: { row: TeamStanding; isFirst: boolean }) {
  const badge = rankBadgeStyle(row.rank);
  return (
    <motion.div
      initial={{ opacity: 0, y: isFirst ? 10 : 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      className={`relative flex items-center gap-4 rounded-2xl border bg-white p-5 transition-shadow hover:shadow-md ${
        isFirst
          ? 'border-slate-200/90 shadow-md shadow-slate-900/5 lg:-mt-3 lg:py-6'
          : 'border-slate-200/80 shadow-sm shadow-slate-900/4'
      }`}
    >
      <div className="relative shrink-0 pt-2">
        <span
          className={`absolute -top-1 left-1/2 -translate-x-1/2 z-20 rounded-full px-2.5 py-0.5 text-[11px] font-bold leading-tight whitespace-nowrap ${badge.cls}`}
        >
          {badge.label}
        </span>
        <TeamAvatar
          code={row.team.code}
          accentColor={row.team.accentColor}
          size={isFirst ? 'lg' : 'md'}
        />
      </div>

      <div className="min-w-0 flex-1">
        <h3 className={`font-display font-bold text-slate-900 truncate ${isFirst ? 'text-lg' : 'text-base'}`}>
          {row.team.name}
        </h3>
        <p className="mt-0.5 text-xs text-slate-500 truncate">
          {row.team.leaderName || `House ${row.team.code}`} · {row.candidateCount} members
        </p>
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-1.5">
          <Trophy className="h-3.5 w-3.5 text-amber-500 shrink-0" />
          <span className="font-mono-num text-xs font-bold text-slate-900">
            {row.totalPoints.toLocaleString()} pts
          </span>
        </div>
      </div>
    </motion.div>
  );
}

function PodiumIndividualCard({
  row,
  isFirst,
  onSelect,
}: {
  row: IndividualStanding;
  isFirst: boolean;
  onSelect?: (candidateId: string) => void;
}) {
  const badge = rankBadgeStyle(row.rank);
  return (
    <motion.button
      type="button"
      onClick={() => onSelect?.(row.candidate.id)}
      initial={{ opacity: 0, y: isFirst ? 10 : 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      className={`relative flex w-full text-left items-center gap-4 rounded-2xl border bg-white p-5 transition-all hover:shadow-md hover:border-red-200 cursor-pointer ${
        isFirst
          ? 'border-slate-200/90 shadow-md shadow-slate-900/5 lg:-mt-3 lg:py-6'
          : 'border-slate-200/80 shadow-sm shadow-slate-900/4'
      }`}
    >
      <div className="relative shrink-0 pt-2">
        <span
          className={`absolute -top-1 left-1/2 -translate-x-1/2 z-20 rounded-full px-2.5 py-0.5 text-[11px] font-bold leading-tight whitespace-nowrap ${badge.cls}`}
        >
          {badge.label}
        </span>
        <TeamAvatar
          code={getInitials(row.candidate.name)}
          accentColor={row.teamAccent}
          size={isFirst ? 'lg' : 'md'}
        />
      </div>

      <div className="min-w-0 flex-1">
        <h3 className={`font-display font-bold text-slate-900 truncate ${isFirst ? 'text-lg' : 'text-base'}`}>
          {row.candidate.name}
        </h3>
        <p className="mt-0.5 text-xs text-slate-500 truncate">
          {row.candidate.chestNumber} · {row.teamName}
        </p>
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-1.5">
          <Trophy className="h-3.5 w-3.5 text-amber-500 shrink-0" />
          <span className="font-mono-num text-xs font-bold text-slate-900">
            {row.totalIndividualPoints.toLocaleString()} pts
          </span>
        </div>
      </div>
    </motion.button>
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

  // Tab 4: Student Profiles filters
  const [profileSearch, setProfileSearch] = useState('');
  const [profileTeamFilter, setProfileTeamFilter] = useState<string>('All');
  const [profileSectionFilter, setProfileSectionFilter] = useState<string>('All');
  const [downloadingCertKey, setDownloadingCertKey] = useState<string | null>(null);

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
    subtitle: string;
    icon: typeof Trophy;
  }[] = [
    {
      id: 'leaderboard',
      title: 'Leaderboard',
      subtitle: 'Top performers & teams',
      icon: Trophy,
    },
    {
      id: 'section-leaderboard',
      title: 'Section Leaderboard',
      subtitle: 'Section-wise toppers',
      icon: BarChart3,
    },
    {
      id: 'programmes',
      title: 'Programmes',
      subtitle: 'Event winners',
      icon: Star,
    },
    {
      id: 'profiles',
      title: 'Student Profiles',
      subtitle: 'All participants',
      icon: Users,
    },
  ];

  return (
    <div className="relative z-10 mx-auto max-w-[1260px] px-4 sm:px-8 pt-8 pb-24">
      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* LEFT SIDEBAR NAVIGATION (Matches reference screenshot) */}
        <aside className="no-print w-full lg:w-[272px] shrink-0 lg:sticky lg:top-24">
          <div className="rounded-2xl border border-slate-200/80 bg-white/95 p-3 shadow-xs backdrop-blur-md">
            <nav aria-label="Results sections" className="grid grid-cols-2 lg:grid-cols-1 gap-2">
              {sidebarItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedCandidateId(null);
                      setSelectedProgramResultId(null);
                      setActiveSection(item.id);
                    }}
                    className={`flex items-center gap-3.5 rounded-xl px-3.5 py-3.5 text-left transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#DC1E1E] text-white shadow-md shadow-red-600/20'
                        : 'bg-white text-slate-800 hover:bg-slate-50 border border-transparent hover:border-slate-200/80'
                    }`}
                  >
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                        isActive
                          ? 'bg-white text-[#DC1E1E]'
                          : 'bg-red-50 text-red-500 border border-red-100'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div
                        className={`font-display text-sm font-bold leading-snug truncate ${
                          isActive ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {item.title}
                      </div>
                      <div
                        className={`text-xs mt-0.5 truncate ${
                          isActive ? 'text-red-100' : 'text-slate-500'
                        }`}
                      >
                        {item.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* RIGHT MAIN CONTENT AREA */}
        <main className="flex-1 min-w-0 w-full">
          {/* ========================================================= */}
          {/* VIEW 1: LEADERBOARD (Teams | Individuals + Podium + Other) */}
          {/* ========================================================= */}
          {activeSection === 'leaderboard' && (
            <div className="space-y-8">
              {/* Clean Underline Sub-Tabs: Teams | Individuals */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80">
                <div className="flex items-center gap-7">
                  {(
                    [
                      { id: 'teams', label: 'Teams' },
                      { id: 'individuals', label: 'Individuals' },
                    ] as { id: LeaderboardSubTab; label: string }[]
                  ).map((tab) => {
                    const active = leaderboardTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setLeaderboardTab(tab.id)}
                        className={`relative pb-3 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          active ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {tab.label}
                        {active && (
                          <motion.span
                            layoutId="results-leaderboard-underline"
                            className="absolute inset-x-0 -bottom-[1px] h-[2.5px] rounded-full bg-[#DC1E1E]"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {leaderboardTab === 'individuals' && (
                  <div className="inline-flex items-center gap-1 pb-2">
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
                        className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          indivDivision === div.id
                            ? 'bg-[#DC1E1E] text-white'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        {div.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* TEAMS SUB-TAB */}
              {leaderboardTab === 'teams' && (
                <div className="space-y-9">
                  {podiumTeams.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2 items-center">
                      {podiumTeams.map((row) => (
                        <PodiumTeamCard
                          key={row.team.id}
                          row={row}
                          isFirst={row.rank === 1}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
                      No teams have been configured yet.
                    </div>
                  )}

                  {otherTeams.length > 0 && (
                    <div className="space-y-4">
                      <h2 className="font-display text-base font-bold text-slate-900">
                        Other Teams
                      </h2>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {otherTeams.map((row) => (
                          <div
                            key={row.team.id}
                            className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-2xs hover:shadow-sm transition-shadow"
                          >
                            <div className="flex items-center gap-4 min-w-0">
                              <div className="flex flex-col items-start gap-1.5 shrink-0">
                                <span className="text-[11px] font-medium text-slate-500 font-mono-num">
                                  Rank #{row.rank}
                                </span>
                                <TeamAvatar
                                  code={row.team.code}
                                  accentColor={row.team.accentColor}
                                  size="sm"
                                />
                              </div>
                              <div className="min-w-0">
                                <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
                                  {row.team.name}
                                </h3>
                                <p className="mt-0.5 text-xs text-slate-500 truncate">
                                  House {row.team.code} · {row.candidateCount} members
                                </p>
                                <p className="mt-1 text-[11px] text-slate-400 font-mono-num">
                                  Ind {row.individualPoints} · Grp {row.groupPoints} · {row.goldCount} 1st
                                </p>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <span className="font-mono-num text-lg sm:text-xl font-bold text-slate-900">
                                {row.totalPoints.toLocaleString()}
                              </span>
                              <span className="ml-1 text-xs text-slate-500">Points</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* INDIVIDUALS SUB-TAB */}
              {leaderboardTab === 'individuals' && (
                <div className="space-y-9">
                  {podiumIndividuals.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2 items-center">
                      {podiumIndividuals.map((row) => (
                        <PodiumIndividualCard
                          key={row.candidate.id}
                          row={row}
                          isFirst={row.rank === 1}
                          onSelect={(cid) => openCandidateProfile(cid, 'leaderboard')}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
                      No individual points declared yet for this division.
                    </div>
                  )}

                  {otherIndividuals.length > 0 && (
                    <div className="space-y-4">
                      <h2 className="font-display text-base font-bold text-slate-900">
                        Other Top Performers
                      </h2>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {otherIndividuals.map((row) => (
                          <button
                            key={row.candidate.id}
                            type="button"
                            onClick={() => openCandidateProfile(row.candidate.id, 'leaderboard')}
                            className="flex w-full text-left items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-2xs hover:shadow-sm hover:border-red-200 transition-all cursor-pointer"
                          >
                            <div className="flex items-center gap-4 min-w-0">
                              <div className="flex flex-col items-start gap-1.5 shrink-0">
                                <span className="text-[11px] font-medium text-slate-500 font-mono-num">
                                  Rank #{row.rank}
                                </span>
                                <TeamAvatar
                                  code={getInitials(row.candidate.name)}
                                  accentColor={row.teamAccent}
                                  size="sm"
                                />
                              </div>
                              <div className="min-w-0">
                                <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
                                  {row.candidate.name}
                                </h3>
                                <p className="mt-0.5 text-xs text-slate-500 truncate">
                                  {row.candidate.chestNumber} · {row.teamName} · {row.candidate.section}
                                </p>
                                <p className="mt-1 text-[11px] text-slate-400 font-mono-num">
                                  {row.firstPlaces} Firsts · {row.gradeACount} Grade A · {row.eventCount} events
                                </p>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <span className="font-mono-num text-lg sm:text-xl font-bold text-slate-900">
                                {row.totalIndividualPoints.toLocaleString()}
                              </span>
                              <span className="ml-1 text-xs text-slate-500">Points</span>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ========================================================= */}
          {/* VIEW 2: SECTION LEADERBOARD (Section-wise teams & toppers)*/}
          {/* ========================================================= */}
          {activeSection === 'section-leaderboard' && (
            <div className="space-y-8">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80">
                <div className="flex flex-wrap items-center gap-6">
                  {sectionOptions.map((sec) => {
                    const active = selectedSectionTab === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setSelectedSectionTab(sec)}
                        className={`relative pb-3 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          active ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {sec}
                        {active && (
                          <motion.span
                            layoutId="results-section-underline"
                            className="absolute inset-x-0 -bottom-[1px] h-[2.5px] rounded-full bg-[#DC1E1E]"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="inline-flex items-center gap-1 pb-2">
                  {(
                    [
                      { id: 'teams', label: 'Team' },
                      { id: 'individuals', label: 'Individual' },
                    ] as { id: LeaderboardSubTab; label: string }[]
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setSectionLeaderboardTab(mode.id)}
                      className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        sectionLeaderboardTab === mode.id
                          ? 'bg-[#DC1E1E] text-white'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>

              {sectionLeaderboardTab === 'teams' ? (
                <div className="space-y-9">
                  {podiumSectionTeams.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2 items-center">
                      {podiumSectionTeams.map((row) => (
                        <PodiumTeamCard
                          key={`${selectedSectionTab}-${row.team.id}`}
                          row={row}
                          isFirst={row.rank === 1}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
                      No team results recorded in the {selectedSectionTab} section yet.
                    </div>
                  )}

                  {otherSectionTeams.length > 0 && (
                    <div className="space-y-4">
                      <h2 className="font-display text-base font-bold text-slate-900">
                        Other {selectedSectionTab} Teams
                      </h2>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {otherSectionTeams.map((row) => (
                          <div
                            key={`${selectedSectionTab}-${row.team.id}`}
                            className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-2xs hover:shadow-sm transition-shadow"
                          >
                            <div className="flex items-center gap-4 min-w-0">
                              <div className="flex flex-col items-start gap-1.5 shrink-0">
                                <span className="text-[11px] font-medium text-slate-500 font-mono-num">
                                  Rank #{row.rank}
                                </span>
                                <TeamAvatar
                                  code={row.team.code}
                                  accentColor={row.team.accentColor}
                                  size="sm"
                                />
                              </div>
                              <div className="min-w-0">
                                <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
                                  {row.team.name}
                                </h3>
                                <p className="mt-0.5 text-xs text-slate-500 truncate">
                                  House {row.team.code} · {row.candidateCount} {selectedSectionTab} members
                                </p>
                                <p className="mt-1 text-[11px] text-slate-400 font-mono-num">
                                  Ind {row.individualPoints} · Grp {row.groupPoints} · {row.goldCount} 1st
                                </p>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <span className="font-mono-num text-lg sm:text-xl font-bold text-slate-900">
                                {row.totalPoints.toLocaleString()}
                              </span>
                              <span className="ml-1 text-xs text-slate-500">Points</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-9">
                  {podiumSection.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2 items-center">
                      {podiumSection.map((row) => (
                        <PodiumIndividualCard
                          key={row.candidate.id}
                          row={row}
                          isFirst={row.rank === 1}
                          onSelect={(cid) => openCandidateProfile(cid, 'section-leaderboard')}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
                      No individual results recorded in the {selectedSectionTab} section yet.
                    </div>
                  )}

                  {otherSectionStandings.length > 0 && (
                    <div className="space-y-4">
                      <h2 className="font-display text-base font-bold text-slate-900">
                        Other {selectedSectionTab} Performers
                      </h2>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {otherSectionStandings.map((row) => (
                          <button
                            key={row.candidate.id}
                            type="button"
                            onClick={() => openCandidateProfile(row.candidate.id, 'section-leaderboard')}
                            className="flex w-full text-left items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-2xs hover:shadow-sm hover:border-red-200 transition-all cursor-pointer"
                          >
                            <div className="flex items-center gap-4 min-w-0">
                              <div className="flex flex-col items-start gap-1.5 shrink-0">
                                <span className="text-[11px] font-medium text-slate-500 font-mono-num">
                                  Rank #{row.rank}
                                </span>
                                <TeamAvatar
                                  code={getInitials(row.candidate.name)}
                                  accentColor={row.teamAccent}
                                  size="sm"
                                />
                              </div>
                              <div className="min-w-0">
                                <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
                                  {row.candidate.name}
                                </h3>
                                <p className="mt-0.5 text-xs text-slate-500 truncate">
                                  {row.candidate.chestNumber} · {row.teamName}
                                </p>
                                <p className="mt-1 text-[11px] text-slate-400 font-mono-num">
                                  {row.firstPlaces} Firsts · {row.gradeACount} Grade A · {row.eventCount} events
                                </p>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <span className="font-mono-num text-lg sm:text-xl font-bold text-slate-900">
                                {row.totalIndividualPoints.toLocaleString()}
                              </span>
                              <span className="ml-1 text-xs text-slate-500">Points</span>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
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
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white border border-slate-200/80 text-slate-700 shadow-2xs hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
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
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:border-red-300 hover:bg-red-50/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5 text-[#DC1E1E]" />
                  <span>Print Result</span>
                </button>
              </div>

              {/* Full Results Table Card */}
              <article className="print-surface overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm">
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
                    {activeProgramCard.sortedEntries.length} scored{' '}
                    {activeProgramCard.sortedEntries.length === 1 ? 'entry' : 'entries'}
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
                      {activeProgramCard.sortedEntries.map((entry, idx) => (
                        <tr
                          key={`${activeProgramCard.result.id}-${entry.registrationId}-${idx}`}
                          className="hover:bg-slate-50/70"
                        >
                          <td className="py-3.5 px-6 font-semibold">
                            <span
                              className={
                                entry.position === 1
                                  ? 'text-blue-600'
                                  : entry.position === 2
                                  ? 'text-[#DC1E1E]'
                                  : entry.position === 3
                                  ? 'text-amber-600'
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
                                    className="font-semibold text-slate-900 hover:text-[#DC1E1E] hover:underline cursor-pointer"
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
                      ))}
                    </tbody>
                  </table>
                </div>
              </article>
            </motion.div>
          ) : activeSection === 'programmes' ? (
            <div className="space-y-6">
              {/* Top Search & Filter Toolbar Card (Matches Reference Screenshot) */}
              <div className="no-print rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-2xs space-y-4">
                <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
                  {/* Search Events Input */}
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search events..."
                      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-red-500 focus:outline-none"
                    />
                  </div>

                  {/* Three Filter Select Controls: Date Range, Venue, Section */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                    <label className="relative flex items-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:border-slate-300 transition-colors">
                      <Calendar className="h-3.5 w-3.5 text-[#DC1E1E] mr-2 shrink-0" />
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

                {/* Row 2: All | Today | Tomorrow Pills */}
                <div className="flex flex-wrap items-center gap-2">
                  {(['All', 'Today', 'Tomorrow'] as const).map((dayOpt) => {
                    const active = quickDayFilter === dayOpt;
                    return (
                      <button
                        key={dayOpt}
                        type="button"
                        onClick={() => {
                          setQuickDayFilter(dayOpt);
                          if (dayOpt !== 'All') setDateRangeFilter('All');
                        }}
                        className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'border border-red-300 bg-red-50 text-[#DC1E1E]'
                            : 'bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        {dayOpt}
                      </button>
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
                      'bg-[#DC1E1E] text-white',
                      'bg-[#2F7FE3] text-white',
                      'bg-[#F5A623] text-slate-900',
                      'bg-[#64748B] text-white',
                      'bg-[#8B7AB8] text-white',
                      'bg-[#A3A380] text-white',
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
                        className="group w-full text-left rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs hover:shadow-md hover:border-red-200 transition-all flex flex-col justify-between gap-5 cursor-pointer"
                      >
                        {/* Card Top: Title + Section & Category Pills + Published Date */}
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-3">
                            <h3 className="font-display text-base font-bold text-slate-900 leading-snug line-clamp-2 group-hover:text-[#DC1E1E] transition-colors">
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
                                    ? 'bg-[#DC1E1E] text-white'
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

                        {/* Center 3-Tile Winner Podium [2nd Red, 1st Blue (Larger), 3rd Yellow] */}
                        <div className="flex items-center justify-center gap-3 py-1">
                          {winner2 ? (
                            <div
                              title={`2nd Place: ${winner2.name} (${winner2.points} pts)`}
                              className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#DC1E1E] font-display text-sm font-bold text-white shadow-sm"
                            >
                              {winner2.initials}
                            </div>
                          ) : (
                            <div className="h-12 w-12 rounded-xl border border-dashed border-slate-200 bg-slate-50/70" />
                          )}

                          {winner1 ? (
                            <div
                              title={`1st Place: ${winner1.name} (${winner1.points} pts)`}
                              className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#2F7FE3] font-display text-lg font-bold text-white shadow-md shadow-blue-500/20"
                            >
                              {winner1.initials}
                            </div>
                          ) : (
                            <div className="h-16 w-16 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70" />
                          )}

                          {winner3 ? (
                            <div
                              title={`3rd Place: ${winner3.name} (${winner3.points} pts)`}
                              className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#F5A623] font-display text-sm font-bold text-slate-900 shadow-sm"
                            >
                              {winner3.initials}
                            </div>
                          ) : (
                            <div className="h-12 w-12 rounded-xl border border-dashed border-slate-200 bg-slate-50/70" />
                          )}
                        </div>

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
                <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
                  <p className="font-display text-base font-bold text-slate-900">No Matching Programmes</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Try clearing your search or switching Date Range, Venue, or Section filters.
                  </p>
                </div>
              )}
            </div>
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
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white border border-slate-200/80 text-slate-700 shadow-2xs hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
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

              {/* Hero Candidate Summary Card */}
              <div className="rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-8 shadow-sm shadow-slate-900/5">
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

                  {/* Right: 2x2 Soft-Tinted KPI Tiles */}
                  <div className="grid grid-cols-2 gap-3.5 w-full xl:w-[296px] shrink-0">
                    <div className="flex flex-col items-center justify-center rounded-2xl border border-rose-200/80 bg-rose-50/85 px-4 py-4 text-center">
                      <Target className="h-5 w-5 text-[#DC1E1E]" />
                      <div className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
                        {activeCandidateProfile.totalPoints.toLocaleString()}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">Total Points</div>
                    </div>

                    <div className="flex flex-col items-center justify-center rounded-2xl border border-sky-200/80 bg-sky-50/85 px-4 py-4 text-center">
                      <BookOpen className="h-5 w-5 text-blue-600" />
                      <div className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
                        {activeCandidateProfile.participations.length}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">Programmes</div>
                    </div>

                    <div className="flex flex-col items-center justify-center rounded-2xl border border-amber-200/80 bg-amber-50/75 px-4 py-4 text-center">
                      <TrendingUp className="h-5 w-5 text-amber-600" />
                      <div className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
                        {activeCandidateProfile.avgScore.toLocaleString()}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">Avg Score</div>
                    </div>

                    <div className="flex flex-col items-center justify-center rounded-2xl border border-yellow-200/90 bg-yellow-50/85 px-4 py-4 text-center">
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
                          className={`group relative overflow-hidden flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-xs transition-all duration-200 ${
                            canDownloadCert
                              ? 'hover:border-red-200 hover:shadow-md hover:-translate-y-0.5'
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
                                className="inline-flex items-center gap-2 rounded-xl bg-[#DC1E1E] px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-md shadow-red-500/20 hover:bg-red-700 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-70 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2"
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
                  <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                    No programme results or registrations recorded for this candidate yet.
                  </div>
                )}
              </div>
            </motion.div>
          ) : activeSection === 'profiles' ? (
            <div className="space-y-6">
              <div className="border-b border-slate-200/80 pb-4">
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Student Profiles
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select any of the {candidates.length} registered participants to open their full Candidate Profile.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-6 relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={profileSearch}
                    onChange={(e) => setProfileSearch(e.target.value)}
                    placeholder="Search student name, chest number, or team..."
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-red-500 focus:outline-none"
                  />
                </div>
                <div className="md:col-span-3">
                  <select
                    aria-label="Filter profiles by team"
                    value={profileTeamFilter}
                    onChange={(e) => setProfileTeamFilter(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:border-red-500 focus:outline-none"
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
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:border-red-500 focus:outline-none"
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

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {studentProfiles.map((profile) => (
                  <button
                    key={profile.candidate.id}
                    type="button"
                    onClick={() => openCandidateProfile(profile.candidate.id, 'profiles')}
                    className="w-full text-left rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs hover:shadow-md hover:border-red-200 transition-all flex flex-col justify-between gap-4 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#DC1E1E] via-[#EA580C] to-[#F59E0B] font-display text-sm font-bold text-white shadow-sm">
                          {getInitials(profile.candidate.name)}
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-display text-base font-bold text-slate-900 truncate">
                            {profile.candidate.name}
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-500 truncate">
                            <span className="font-mono-num font-semibold text-slate-700">
                              {profile.candidate.chestNumber}
                            </span>
                            <span className="mx-1.5">·</span>
                            <span>{profile.teamName}</span>
                            <span className="mx-1.5">·</span>
                            <span>{profile.candidate.section}</span>
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-mono-num text-lg font-bold text-[#DC1E1E]">
                          {profile.totalPoints}
                        </div>
                        <div className="text-[11px] text-slate-500">pts · #{profile.overallRank}</div>
                      </div>
                    </div>

                    {profile.awards.length > 0 ? (
                      <div className="border-t border-slate-100 pt-3 space-y-1.5">
                        {profile.awards.slice(0, 3).map((aw, idx) => (
                          <div
                            key={`${profile.candidate.id}-aw-${idx}`}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="inline-flex items-center gap-1.5 text-slate-700 truncate">
                              <Award className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                              <span className="truncate font-medium">{aw.programName}</span>
                              <span className="text-slate-400">({aw.itemType})</span>
                            </span>
                            <span className="font-mono-num text-slate-600 shrink-0">
                              {aw.position > 0 ? `${positionLabel(aw.position)}` : ''}
                              {aw.grade !== 'None' ? `${aw.position > 0 ? ' · ' : ''}Grade ${aw.grade}` : ''}
                            </span>
                          </div>
                        ))}
                        {profile.awards.length > 3 && (
                          <p className="text-[11px] text-slate-400">
                            +{profile.awards.length - 3} more event results
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="border-t border-slate-100 pt-3 text-xs text-slate-400">
                        {profile.participations.length > 0
                          ? `${profile.participations.length} participated programme(s) · Click to view profile`
                          : 'Registered participant · Click to view profile'}
                      </div>
                    )}
                  </button>
                ))}

                {studentProfiles.length === 0 && (
                  <div className="col-span-full rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
                    No student profiles match your current filters.
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </main>
      </div>
    </div>
  );
}
