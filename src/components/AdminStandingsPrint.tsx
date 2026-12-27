import { useMemo, useState, type ReactNode } from 'react';
import { jsPDF } from 'jspdf';
import { Award, Download, FileText, Printer, Trophy, Users } from 'lucide-react';
import { useFestival } from '../context/FestivalContext';
import { useToast } from '../context/ToastContext';
import { drawAnekMalayalamMasthead } from '../lib/pdfMastheadFont';
import {
  PdfColumnSelector,
  computePdfColumns,
  toggleHiddenPdfColumn,
  type PdfColumnDef,
} from './PdfColumnSelector';
import { computeIndividualStandings, computeTeamStandings } from '../lib/scoring';
import type { Candidate, ProgramResult, TeamStanding } from '../types/festival';

type TeamColKey = 'rank' | 'team' | 'ind' | 'grp' | 'medals' | 'gradeA' | 'total';
type TopperColKey = 'rank' | 'chest' | 'name' | 'team' | 'items' | 'medals' | 'gradeA' | 'points';

const TEAM_COLUMNS: readonly PdfColumnDef<TeamColKey>[] = [
  { key: 'rank', label: 'Rank', weight: 13 },
  { key: 'team', label: 'Team Name', weight: 56 },
  { key: 'ind', label: 'Ind.', weight: 16 },
  { key: 'grp', label: 'Grp.', weight: 16 },
  { key: 'medals', label: '1/2/3', weight: 22 },
  { key: 'gradeA', label: 'A-Gr', weight: 13 },
  { key: 'total', label: 'Total', weight: 20 },
];

const TOPPER_COLUMNS: readonly PdfColumnDef<TopperColKey>[] = [
  { key: 'rank', label: 'Rank', weight: 14 },
  { key: 'chest', label: 'Chest', weight: 20 },
  { key: 'name', label: 'Candidate Name', weight: 50 },
  { key: 'team', label: 'Team', weight: 36 },
  { key: 'items', label: 'Items', weight: 13 },
  { key: 'medals', label: '1/2/3', weight: 22 },
  { key: 'gradeA', label: 'A-Gr', weight: 13 },
  { key: 'points', label: 'Points', weight: 18 },
];

const INPUT_CLS =
  'rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:outline-none';
const CARD_CLS = 'rounded-xl border border-slate-200 bg-white shadow-xs';

type ReportMode = 'both' | 'teams' | 'toppers';
type GroupByMode = 'section' | 'discipline';
type ScoringBasis = 'individual' | 'all';

interface TopperRow {
  rank: number;
  isTied: boolean;
  candidate: Candidate;
  teamName: string;
  teamCode: string;
  totalPoints: number;
  eventCount: number;
  firstPlaces: number;
  secondPlaces: number;
  thirdPlaces: number;
  gradeACount: number;
}

interface TeamOverallRow extends TeamStanding {
  bucketPoints: Record<string, number>;
}

const SECTION_ORDER_RANK = (sec: string): number => {
  const norm = (sec || 'General').trim().toLowerCase();
  if (norm === 'junior') return 0;
  if (norm === 'senior') return 1;
  if (norm === 'general') return 2;
  return 3;
};

const formatBucketLabel = (name: string, groupBy: GroupByMode): string => {
  const clean = (name || 'General').trim() || 'General';
  if (groupBy === 'section') {
    return /category$/i.test(clean) ? clean : `${clean} Category`;
  }
  return clean;
};

const shortBucketHeader = (name: string): string => {
  const clean = (name || '').trim();
  if (clean.length <= 8) return clean;
  return `${clean.slice(0, 6)}.`;
};

const getDefaultDocLabel = (mode: ReportMode): string => {
  if (mode === 'teams') return 'TEAM LEADERBOARD';
  if (mode === 'toppers') return 'CURRENT TOPPERS LIST';
  return 'TEAM LEADERBOARD & TOPPERS';
};

function computeCustomTopperRows(
  candidates: Candidate[],
  teams: { id: string; name: string; code: string }[],
  scopedResults: ProgramResult[],
  scoringBasis: ScoringBasis,
  candidateSectionFilter: string | 'ALL'
): TopperRow[] {
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const map = new Map<string, Omit<TopperRow, 'rank' | 'isTied'>>();

  for (const cand of candidates) {
    if (candidateSectionFilter !== 'ALL' && cand.section !== candidateSectionFilter) continue;
    const team = teamMap.get(cand.teamId);
    map.set(cand.id, {
      candidate: cand,
      teamName: team?.name || 'Unassigned',
      teamCode: team?.code || '---',
      totalPoints: 0,
      eventCount: 0,
      firstPlaces: 0,
      secondPlaces: 0,
      thirdPlaces: 0,
      gradeACount: 0,
    });
  }

  for (const res of scopedResults) {
    if (scoringBasis === 'individual' && res.itemType !== 'Individual') continue;
    for (const entry of res.entries) {
      const targetIds = scoringBasis === 'individual' ? entry.candidateIds.slice(0, 1) : entry.candidateIds;
      for (const cid of targetIds) {
        if (!cid) continue;
        const bucket = map.get(cid);
        if (!bucket) continue;
        bucket.totalPoints += entry.totalPoints;
        bucket.eventCount += 1;
        if (entry.position === 1) bucket.firstPlaces += 1;
        else if (entry.position === 2) bucket.secondPlaces += 1;
        else if (entry.position === 3) bucket.thirdPlaces += 1;
        if (entry.grade === 'A') bucket.gradeACount += 1;
      }
    }
  }

  const active = Array.from(map.values())
    .filter((row) => row.totalPoints > 0 || row.eventCount > 0)
    .sort((a, b) => {
      if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
      if (b.firstPlaces !== a.firstPlaces) return b.firstPlaces - a.firstPlaces;
      if (b.gradeACount !== a.gradeACount) return b.gradeACount - a.gradeACount;
      if (b.secondPlaces !== a.secondPlaces) return b.secondPlaces - a.secondPlaces;
      return a.candidate.name.localeCompare(b.candidate.name);
    });

  return active.map((row, idx) => {
    const prev = idx > 0 ? active[idx - 1] : null;
    const next = idx < active.length - 1 ? active[idx + 1] : null;
    const isTied =
      (prev !== null && prev.totalPoints === row.totalPoints) ||
      (next !== null && next.totalPoints === row.totalPoints);
    return { ...row, rank: idx + 1, isTied };
  });
}

export function AdminStandingsPrint() {
  const { settings, teams, candidates, programs, results } = useFestival();
  const { notify } = useToast();

  // Report & layout state
  const [reportMode, setReportMode] = useState<ReportMode>('both');
  const [groupBy, setGroupBy] = useState<GroupByMode>('section');
  const [selectedBucket, setSelectedBucket] = useState<string>('ALL');
  const [topLimit, setTopLimit] = useState<number>(5); // 0 = All ranked
  const [scoringBasis, setScoringBasis] = useState<ScoringBasis>('individual');

  const [includeOverallBreakdown, setIncludeOverallBreakdown] = useState(true);
  const [includeTeamByCategory, setIncludeTeamByCategory] = useState(true);
  const [separatePagesByCategory, setSeparatePagesByCategory] = useState(true);
  const [includeAsOfDate, setIncludeAsOfDate] = useState(true);
  const [includeSignatures, setIncludeSignatures] = useState(false);

  // Masthead state
  const [festHeading, setFestHeading] = useState(settings.festName);
  const [festMotto, setFestMotto] = useState(settings.tagline);
  const [docLabel, setDocLabel] = useState(getDefaultDocLabel('both'));
  const [pdfTheme, setPdfTheme] = useState<'crimson' | 'bw'>('crimson');
  const [hiddenTeamCols, setHiddenTeamCols] = useState<TeamColKey[]>([]);
  const [hiddenTopperCols, setHiddenTopperCols] = useState<TopperColKey[]>([]);
  const [isExporting, setIsExporting] = useState(false);

  const isCrimson = pdfTheme === 'crimson';
  const showTeams = reportMode === 'both' || reportMode === 'teams';
  const showToppers = reportMode === 'both' || reportMode === 'toppers';

  const handleToggleTeamCol = (key: TeamColKey) => {
    setHiddenTeamCols((prev) => {
      const { next, blocked } = toggleHiddenPdfColumn(prev, key, TEAM_COLUMNS.length);
      if (blocked) notify('At least one column must remain visible.', 'warning');
      return next;
    });
  };

  const handleToggleTopperCol = (key: TopperColKey) => {
    setHiddenTopperCols((prev) => {
      const { next, blocked } = toggleHiddenPdfColumn(prev, key, TOPPER_COLUMNS.length);
      if (blocked) notify('At least one column must remain visible.', 'warning');
      return next;
    });
  };

  const buildTeamColDefs = (extraHeaders: string[]) => {
    const defs: PdfColumnDef<string>[] = [];
    TEAM_COLUMNS.forEach((c) => {
      if (c.key === 'ind' && extraHeaders.length > 0) {
        extraHeaders.forEach((eh, i) => {
          defs.push({ key: `ext:${i}`, label: shortBucketHeader(eh), weight: 15 });
        });
      }
      defs.push({ key: c.key, label: c.label, weight: c.weight });
    });
    return defs;
  };

  const handleModeChange = (nextMode: ReportMode) => {
    setReportMode(nextMode);
    setDocLabel(getDefaultDocLabel(nextMode));
  };

  const handleGroupByChange = (nextGroupBy: GroupByMode) => {
    setGroupBy(nextGroupBy);
    setSelectedBucket('ALL');
  };

  const programMap = useMemo(() => new Map(programs.map((p) => [p.id, p])), [programs]);
  const candidateMap = useMemo(() => new Map(candidates.map((c) => [c.id, c])), [candidates]);

  const getResultBucket = (res: ProgramResult): string => {
    if (groupBy === 'discipline') {
      return (res.category || 'General').trim() || 'General';
    }
    const progSec = programMap.get(res.programId)?.section;
    if (progSec && progSec.trim()) return progSec.trim();
    const firstCandId = res.entries[0]?.candidateIds[0];
    const candSec = firstCandId ? candidateMap.get(firstCandId)?.section : undefined;
    return (candSec && candSec.trim()) || 'General';
  };

  // All ordered categories (sections or disciplines)
  const availableBuckets = useMemo(() => {
    const set = new Set<string>();
    if (groupBy === 'section') {
      for (const s of settings.sections) {
        if (s.trim()) set.add(s.trim());
      }
      for (const c of candidates) {
        if (c.section.trim()) set.add(c.section.trim());
      }
      for (const res of results) {
        set.add(getResultBucket(res));
      }
      return Array.from(set).sort((a, b) => {
        const ra = SECTION_ORDER_RANK(a);
        const rb = SECTION_ORDER_RANK(b);
        if (ra !== rb) return ra - rb;
        return a.localeCompare(b);
      });
    }

    for (const c of settings.categories) {
      if (c.trim()) set.add(c.trim());
    }
    for (const res of results) {
      if (res.category.trim()) set.add(res.category.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [groupBy, settings.sections, settings.categories, candidates, results, programMap, candidateMap]);

  const activeBuckets = useMemo(() => {
    if (selectedBucket !== 'ALL' && availableBuckets.includes(selectedBucket)) {
      return [selectedBucket];
    }
    return availableBuckets;
  }, [selectedBucket, availableBuckets]);

  // Overall Team Leaderboard with per-category points breakdown
  const overallTeamStandings: TeamOverallRow[] = useMemo(() => {
    const base = computeTeamStandings(teams, candidates, results);
    const breakdownMap = new Map<string, Record<string, number>>();
    for (const t of teams) {
      breakdownMap.set(t.id, {});
    }
    for (const res of results) {
      const bucket = getResultBucket(res);
      for (const entry of res.entries) {
        const mapObj = breakdownMap.get(entry.teamId);
        if (!mapObj) continue;
        mapObj[bucket] = (mapObj[bucket] || 0) + entry.totalPoints;
      }
    }
    return base.map((row) => ({
      ...row,
      bucketPoints: breakdownMap.get(row.team.id) || {},
    }));
  }, [teams, candidates, results, groupBy, programMap, candidateMap]);

  // Limit inline category columns in Overall table so A4 Portrait stays crisp
  const overallBreakdownCols = useMemo(() => {
    if (!includeOverallBreakdown) return [];
    return availableBuckets.slice(0, 4);
  }, [includeOverallBreakdown, availableBuckets]);

  // Per-Category Team Leaderboard groups
  const teamCategoryGroups = useMemo(() => {
    return activeBuckets.map((bucket) => {
      const scopedResults = results.filter((r) => getResultBucket(r) === bucket);
      const standings = computeTeamStandings(teams, candidates, scopedResults);
      return {
        bucket,
        label: formatBucketLabel(bucket, groupBy),
        resultCount: scopedResults.length,
        standings,
      };
    });
  }, [activeBuckets, results, teams, candidates, groupBy, programMap, candidateMap]);

  // Per-Category Toppers groups
  const topperCategoryGroups = useMemo(() => {
    const sectionSet = new Set(settings.sections.map((s) => s.trim().toLowerCase()));
    const candSectionSet = new Set(candidates.map((c) => c.section.trim().toLowerCase()));

    return activeBuckets.map((bucket) => {
      let rows: TopperRow[];
      const scopedResults = results.filter((r) => getResultBucket(r) === bucket);

      if (groupBy === 'section') {
        const isKnownCandSection =
          sectionSet.has(bucket.toLowerCase()) || candSectionSet.has(bucket.toLowerCase());

        if (isKnownCandSection && scoringBasis === 'individual') {
          // Exact match to live ResultsPortal Section Leaderboard
          rows = computeIndividualStandings(candidates, teams, results, 'overall', bucket).map(
            (r) => ({
              rank: r.rank,
              isTied: r.isTied,
              candidate: r.candidate,
              teamName: r.teamName,
              teamCode: r.teamCode,
              totalPoints: r.totalIndividualPoints,
              eventCount: r.eventCount,
              firstPlaces: r.firstPlaces,
              secondPlaces: r.secondPlaces,
              thirdPlaces: r.thirdPlaces,
              gradeACount: r.gradeACount,
            })
          );
        } else if (isKnownCandSection) {
          rows = computeCustomTopperRows(candidates, teams, results, scoringBasis, bucket);
        } else {
          // e.g. General section programmes — rank participants across those results
          rows = computeCustomTopperRows(candidates, teams, scopedResults, scoringBasis, 'ALL');
        }
      } else {
        rows = computeCustomTopperRows(candidates, teams, scopedResults, scoringBasis, 'ALL');
      }

      const totalRanked = rows.length;
      const limitedRows = topLimit > 0 ? rows.slice(0, topLimit) : rows;
      return {
        bucket,
        label: formatBucketLabel(bucket, groupBy),
        totalRanked,
        rows: limitedRows,
      };
    });
  }, [
    activeBuckets,
    candidates,
    teams,
    results,
    settings.sections,
    groupBy,
    scoringBasis,
    topLimit,
    programMap,
    candidateMap,
  ]);

  const asOfLabel = useMemo(() => {
    const now = new Date();
    return now.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }, [results.length]);

  const visibleTeamCategoryGroups = useMemo(
    () =>
      teamCategoryGroups.filter((g) => g.resultCount > 0 || selectedBucket !== 'ALL'),
    [teamCategoryGroups, selectedBucket]
  );

  const visibleTopperCategoryGroups = useMemo(
    () =>
      topperCategoryGroups.filter((g) => g.rows.length > 0 || selectedBucket !== 'ALL'),
    [topperCategoryGroups, selectedBucket]
  );

  const hasPrintableData =
    (showTeams && (overallTeamStandings.length > 0 || visibleTeamCategoryGroups.length > 0)) ||
    (showToppers && visibleTopperCategoryGroups.length > 0);

  // --- Vector PDF Export (Matching AdminPrintLists A4 Portrait + Anek Malayalam Masthead) ---
  const handleDownloadPdf = async () => {
    if (!hasPrintableData) {
      notify('No published results or standings available to export yet.', 'warning');
      return;
    }
    setIsExporting(true);
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageW = 210;
      const pageH = 297;
      const marginX = 12;
      const contentW = pageW - marginX * 2; // 186 mm
      const xRight = marginX + contentW;
      const bottomLimitY = pageH - 15;

      const primaryRGB: [number, number, number] = isCrimson ? [176, 0, 0] : [0, 0, 0];
      const dashedRGB: [number, number, number] = isCrimson ? [196, 54, 54] : [80, 80, 80];
      const tintRGB: [number, number, number] = isCrimson ? [252, 238, 238] : [240, 240, 240];
      const colorHex = isCrimson ? '#B00000' : '#000000';
      const textRGB: [number, number, number] = [18, 18, 18];

      const h1Title = festHeading.trim() || settings.festName;
      const h2Motto = festMotto.trim() || settings.tagline;
      const subtitle = docLabel.trim() || getDefaultDocLabel(reportMode);

      const setSolid = (width = 0.5) => {
        doc.setLineDashPattern([], 0);
        doc.setDrawColor(...primaryRGB);
        doc.setLineWidth(width);
      };

      const setDashed = () => {
        doc.setDrawColor(...dashedRGB);
        doc.setLineWidth(0.24);
        doc.setLineDashPattern([1.1, 0.9], 0);
      };

      const drawTopMasthead = async (): Promise<number> => {
        let nextY = await drawAnekMalayalamMasthead(doc, {
          h1: h1Title,
          h2: h2Motto,
          label: docLabel.trim() ? subtitle : '',
          pageW,
          contentW,
          startY: 11,
          colorHex,
          primaryRGB,
        });
        if (includeAsOfDate) {
          doc.setFont('times', 'italic');
          doc.setFontSize(8.2);
          doc.setTextColor(80, 80, 80);
          doc.text(
            `As of ${asOfLabel}  ·  ${results.length} Published ${results.length === 1 ? 'Result' : 'Results'}  ·  ${
              scoringBasis === 'individual' ? 'Toppers: Individual Only' : 'Toppers: Individual + Group'
            }`,
            pageW / 2,
            nextY - 1,
            { align: 'center' }
          );
          nextY += 4.5;
        }
        return nextY;
      };

      const drawPill = (startY: number, label: string): number => {
        doc.setFont('times', 'bold');
        doc.setFontSize(10.2);
        const textW = doc.getTextWidth(label);
        const pillW = Math.min(contentW - 4, Math.max(72, textW + 14));
        const pillH = 7.2;
        const pillX = marginX + (contentW - pillW) / 2;
        setSolid(0.35);
        doc.roundedRect(pillX, startY, pillW, pillH, pillH / 2, pillH / 2, 'S');
        doc.setTextColor(...primaryRGB);
        doc.text(label, pageW / 2, startY + pillH * 0.68, { align: 'center' });
        return startY + pillH + 4.2;
      };

      const drawTeamTable = (
        startY: number,
        pillTitle: string,
        rows: {
          rank: number;
          teamName: string;
          teamCode: string;
          extraCols?: number[];
          indPts: number;
          grpPts: number;
          medals: string;
          gradeA: number;
          totalPts: number;
        }[],
        extraHeaders: string[]
      ): number => {
        let y = startY;
        if (y + 30 > bottomLimitY) {
          doc.addPage();
          y = 16;
        }
        y = drawPill(y, pillTitle);

        const colDefs = buildTeamColDefs(extraHeaders);
        const hiddenKeys = hiddenTeamCols.filter((k) => colDefs.some((d) => d.key === k));
        const cols = computePdfColumns(colDefs, hiddenKeys, marginX, contentW);
        const teamCol = cols.find((c) => c.key === 'team');

        const drawHeader = (hy: number): number => {
          const hh = 8.2;
          doc.setFillColor(...primaryRGB);
          doc.rect(marginX, hy, contentW, hh, 'F');
          setSolid(0.5);
          doc.rect(marginX, hy, contentW, hh, 'S');
          doc.setFont('times', 'bold');
          doc.setFontSize(7.8);
          doc.setTextColor(255, 255, 255);
          cols.forEach((col) => {
            doc.text(col.label, col.x + col.width / 2, hy + 5.2, { align: 'center' });
          });
          return hy + hh;
        };

        let tableTopY = y;
        y = drawHeader(y);

        const closeFrame = (by: number) => {
          setSolid(0.5);
          doc.rect(marginX, tableTopY, contentW, by - tableTopY, 'S');
        };

        if (rows.length === 0) {
          const rh = 8.2;
          doc.setFont('times', 'italic');
          doc.setFontSize(8.4);
          doc.setTextColor(95, 95, 95);
          doc.text('No points recorded in this category yet.', pageW / 2, y + 5.3, { align: 'center' });
          y += rh;
        } else {
          rows.forEach((row, idx) => {
            doc.setFont('times', 'normal');
            doc.setFontSize(8.3);
            const teamLines = teamCol
              ? (doc.splitTextToSize(
                  `${row.teamName.toUpperCase()} (${row.teamCode})`,
                  Math.max(10, teamCol.width - 3.2)
                ) as string[])
              : [];
            const rh = Math.max(7.6, Math.max(teamLines.length, 1) * 3.7 + 2.8);

            if (y + rh > bottomLimitY) {
              closeFrame(y);
              doc.addPage();
              y = drawPill(16, `${pillTitle} (Continued)`);
              tableTopY = y;
              y = drawHeader(y);
            }

            if (row.rank === 1 && row.totalPts > 0) {
              doc.setFillColor(...tintRGB);
              doc.rect(marginX, y, contentW, rh, 'F');
            }
            if (idx > 0) {
              setDashed();
              doc.line(marginX, y, xRight, y);
            }

            setDashed();
            cols.forEach((col, cIdx) => {
              if (cIdx > 0) doc.line(col.x, y, col.x, y + rh);
            });
            doc.setLineDashPattern([], 0);

            const vMid = y + rh / 2 + 1.0;
            cols.forEach((col) => {
              if (col.key.startsWith('ext:')) {
                const eIdx = Number(col.key.slice(4));
                doc.setTextColor(...textRGB);
                doc.setFont('times', 'normal');
                doc.setFontSize(8.1);
                doc.text(String((row.extraCols || [])[eIdx] ?? 0), col.x + col.width / 2, vMid, {
                  align: 'center',
                });
                return;
              }
              switch (col.key) {
                case 'rank':
                  doc.setTextColor(...textRGB);
                  doc.setFont('times', 'bold');
                  doc.setFontSize(8.4);
                  doc.text(`#${row.rank}`, col.x + col.width / 2, vMid, { align: 'center' });
                  break;
                case 'team': {
                  doc.setTextColor(...textRGB);
                  doc.setFont('times', 'bold');
                  doc.setFontSize(8.4);
                  const teamStartY = y + (rh - teamLines.length * 3.7) / 2 + 2.7;
                  teamLines.forEach((ln, i) => {
                    doc.text(ln, col.x + 1.8, teamStartY + i * 3.7);
                  });
                  break;
                }
                case 'ind':
                  doc.setTextColor(...textRGB);
                  doc.setFont('times', 'normal');
                  doc.setFontSize(8.1);
                  doc.text(String(row.indPts), col.x + col.width / 2, vMid, { align: 'center' });
                  break;
                case 'grp':
                  doc.setTextColor(...textRGB);
                  doc.setFont('times', 'normal');
                  doc.setFontSize(8.1);
                  doc.text(String(row.grpPts), col.x + col.width / 2, vMid, { align: 'center' });
                  break;
                case 'medals':
                  doc.setTextColor(...textRGB);
                  doc.setFont('times', 'normal');
                  doc.setFontSize(8.1);
                  doc.text(row.medals, col.x + col.width / 2, vMid, { align: 'center' });
                  break;
                case 'gradeA':
                  doc.setTextColor(...textRGB);
                  doc.setFont('times', 'normal');
                  doc.setFontSize(8.1);
                  doc.text(String(row.gradeA), col.x + col.width / 2, vMid, { align: 'center' });
                  break;
                case 'total':
                  doc.setFont('times', 'bold');
                  doc.setFontSize(9.0);
                  doc.setTextColor(...primaryRGB);
                  doc.text(String(row.totalPts), col.x + col.width / 2, vMid, { align: 'center' });
                  break;
              }
            });

            y += rh;
          });
        }

        closeFrame(y);
        return y;
      };

      const drawToppersTable = (
        startY: number,
        pillTitle: string,
        metaLine: string,
        rows: TopperRow[]
      ): number => {
        let y = startY;
        if (y + 32 > bottomLimitY) {
          doc.addPage();
          y = 16;
        }
        y = drawPill(y, pillTitle);
        doc.setFont('times', 'italic');
        doc.setFontSize(8.0);
        doc.setTextColor(75, 75, 75);
        doc.text(metaLine, pageW / 2, y + 0.5, { align: 'center' });
        y += 4.2;

        const cols = computePdfColumns(TOPPER_COLUMNS, hiddenTopperCols, marginX, contentW);
        const nameCol = cols.find((c) => c.key === 'name');
        const teamCol = cols.find((c) => c.key === 'team');

        const drawHeader = (hy: number): number => {
          const hh = 8.2;
          doc.setFillColor(...primaryRGB);
          doc.rect(marginX, hy, contentW, hh, 'F');
          setSolid(0.5);
          doc.rect(marginX, hy, contentW, hh, 'S');
          doc.setFont('times', 'bold');
          doc.setFontSize(7.9);
          doc.setTextColor(255, 255, 255);
          cols.forEach((col) => {
            doc.text(col.label, col.x + col.width / 2, hy + 5.2, { align: 'center' });
          });
          return hy + hh;
        };

        let tableTopY = y;
        y = drawHeader(y);

        const closeFrame = (by: number) => {
          setSolid(0.5);
          doc.rect(marginX, tableTopY, contentW, by - tableTopY, 'S');
        };

        if (rows.length === 0) {
          const rh = 8.2;
          doc.setFont('times', 'italic');
          doc.setFontSize(8.4);
          doc.setTextColor(95, 95, 95);
          doc.text('No ranked toppers in this category yet.', pageW / 2, y + 5.3, { align: 'center' });
          y += rh;
        } else {
          rows.forEach((row, idx) => {
            doc.setFont('times', 'normal');
            doc.setFontSize(8.3);
            const nameLines = nameCol
              ? (doc.splitTextToSize(row.candidate.name.toUpperCase(), Math.max(10, nameCol.width - 3.2)) as string[])
              : [];
            const teamLines = teamCol
              ? (doc.splitTextToSize(
                  `${row.teamName.toUpperCase()} (${row.teamCode})`,
                  Math.max(10, teamCol.width - 2.8)
                ) as string[])
              : [];
            const maxLines = Math.max(nameLines.length, teamLines.length, 1);
            const rh = Math.max(7.6, maxLines * 3.7 + 2.8);

            if (y + rh > bottomLimitY) {
              closeFrame(y);
              doc.addPage();
              y = drawPill(16, `${pillTitle} (Continued)`);
              doc.setFont('times', 'italic');
              doc.setFontSize(8.0);
              doc.setTextColor(75, 75, 75);
              doc.text(metaLine, pageW / 2, y + 0.5, { align: 'center' });
              y += 4.2;
              tableTopY = y;
              y = drawHeader(y);
            }

            if (row.rank === 1 && row.totalPoints > 0) {
              doc.setFillColor(...tintRGB);
              doc.rect(marginX, y, contentW, rh, 'F');
            }
            if (idx > 0) {
              setDashed();
              doc.line(marginX, y, xRight, y);
            }

            setDashed();
            cols.forEach((col, cIdx) => {
              if (cIdx > 0) doc.line(col.x, y, col.x, y + rh);
            });
            doc.setLineDashPattern([], 0);

            const vMid = y + rh / 2 + 1.0;
            cols.forEach((col) => {
              switch (col.key) {
                case 'rank':
                  doc.setTextColor(...textRGB);
                  doc.setFont('times', 'bold');
                  doc.setFontSize(8.2);
                  doc.text(row.isTied ? `#${row.rank}*` : `#${row.rank}`, col.x + col.width / 2, vMid, {
                    align: 'center',
                  });
                  break;
                case 'chest':
                  doc.setTextColor(...textRGB);
                  doc.setFont('times', 'normal');
                  doc.setFontSize(8.1);
                  doc.text(row.candidate.chestNumber.toUpperCase(), col.x + col.width / 2, vMid, {
                    align: 'center',
                  });
                  break;
                case 'name': {
                  doc.setTextColor(...textRGB);
                  const nameStartY = y + (rh - nameLines.length * 3.7) / 2 + 2.7;
                  doc.setFont('times', 'bold');
                  doc.setFontSize(8.2);
                  nameLines.forEach((ln, i) => doc.text(ln, col.x + 1.8, nameStartY + i * 3.7));
                  break;
                }
                case 'team': {
                  doc.setTextColor(...textRGB);
                  const teamStartY = y + (rh - teamLines.length * 3.6) / 2 + 2.6;
                  doc.setFont('times', 'normal');
                  doc.setFontSize(7.6);
                  teamLines.forEach((ln, i) =>
                    doc.text(ln, col.x + col.width / 2, teamStartY + i * 3.6, { align: 'center' })
                  );
                  break;
                }
                case 'items':
                  doc.setTextColor(...textRGB);
                  doc.setFont('times', 'normal');
                  doc.setFontSize(8.1);
                  doc.text(String(row.eventCount), col.x + col.width / 2, vMid, { align: 'center' });
                  break;
                case 'medals':
                  doc.setTextColor(...textRGB);
                  doc.setFont('times', 'normal');
                  doc.setFontSize(8.1);
                  doc.text(`${row.firstPlaces}/${row.secondPlaces}/${row.thirdPlaces}`, col.x + col.width / 2, vMid, {
                    align: 'center',
                  });
                  break;
                case 'gradeA':
                  doc.setTextColor(...textRGB);
                  doc.setFont('times', 'normal');
                  doc.setFontSize(8.1);
                  doc.text(String(row.gradeACount), col.x + col.width / 2, vMid, { align: 'center' });
                  break;
                case 'points':
                  doc.setFont('times', 'bold');
                  doc.setFontSize(9.0);
                  doc.setTextColor(...primaryRGB);
                  doc.text(String(row.totalPoints), col.x + col.width / 2, vMid, { align: 'center' });
                  break;
              }
            });

            y += rh;
          });
        }

        closeFrame(y);
        return y;
      };

      let y = await drawTopMasthead();
      let printedAnything = false;

      // 1. TEAM LEADERBOARD (OVERALL + PER CATEGORY)
      if (showTeams) {
        y = drawTeamTable(
          y,
          'OVERALL TEAM LEADERBOARD',
          overallTeamStandings.map((r) => ({
            rank: r.rank,
            teamName: r.team.name,
            teamCode: r.team.code,
            extraCols: overallBreakdownCols.map((b) => r.bucketPoints[b] || 0),
            indPts: r.individualPoints,
            grpPts: r.groupPoints,
            medals: `${r.goldCount}/${r.silverCount}/${r.bronzeCount}`,
            gradeA: r.gradeACount,
            totalPts: r.totalPoints,
          })),
          overallBreakdownCols
        );
        printedAnything = true;

        if (includeTeamByCategory) {
          for (let i = 0; i < visibleTeamCategoryGroups.length; i++) {
            const g = visibleTeamCategoryGroups[i];
            if (separatePagesByCategory) {
              doc.addPage();
              y = await drawTopMasthead();
            } else {
              y += 9;
            }
            y = drawTeamTable(
              y,
              `TEAM LEADERBOARD — ${g.label.toUpperCase()}`,
              g.standings.map((r) => ({
                rank: r.rank,
                teamName: r.team.name,
                teamCode: r.team.code,
                indPts: r.individualPoints,
                grpPts: r.groupPoints,
                medals: `${r.goldCount}/${r.silverCount}/${r.bronzeCount}`,
                gradeA: r.gradeACount,
                totalPts: r.totalPoints,
              })),
              []
            );
          }
        }
      }

      // 2. CURRENT TOPPERS LIST FROM EACH CATEGORY
      if (showToppers) {
        for (let i = 0; i < visibleTopperCategoryGroups.length; i++) {
          const g = visibleTopperCategoryGroups[i];
          if (printedAnything || i > 0) {
            if (separatePagesByCategory || (printedAnything && i === 0)) {
              doc.addPage();
              y = await drawTopMasthead();
            } else {
              y += 9;
            }
          }
          const topLabel = topLimit > 0 ? `Top ${topLimit}` : 'All Ranked';
          const metaLine = `${topLabel} of ${g.totalRanked} Ranked  ·  Basis: ${
            scoringBasis === 'individual' ? 'Individual Events Only' : 'Individual + Group Events'
          }${g.rows.some((r) => r.isTied) ? '  ·  * Tied points' : ''}`;
          y = drawToppersTable(y, `CURRENT TOPPERS — ${g.label.toUpperCase()}`, metaLine, g.rows);
          printedAnything = true;
        }
      }

      // Optional signature block
      if (includeSignatures) {
        if (y > bottomLimitY - 22) {
          doc.addPage();
          y = 24;
        }
        const sigY = Math.max(y + 15, bottomLimitY - 10);
        const sigLabels = ['TABULATION OFFICER', 'FESTIVAL DIRECTOR', 'PRINCIPAL / CHAIR'];
        const colW = contentW / sigLabels.length;
        setSolid(0.35);
        doc.setFont('times', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(...primaryRGB);
        sigLabels.forEach((lbl, idx) => {
          const sx = marginX + idx * colW + 7;
          const ex = marginX + (idx + 1) * colW - 7;
          doc.line(sx, sigY, ex, sigY);
          doc.text(lbl, (sx + ex) / 2, sigY + 4.2, { align: 'center' });
        });
      }

      const fileSlug =
        reportMode === 'teams'
          ? 'team-leaderboard'
          : reportMode === 'toppers'
            ? 'category-toppers'
            : 'leaderboard-and-toppers';
      doc.save(`${fileSlug}.pdf`);
      notify(`Downloaded ${fileSlug}.pdf!`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'PDF export failed.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const accentText = isCrimson ? 'text-[#B00000]' : 'text-black';
  const accentBorder = isCrimson ? 'border-[#B00000]' : 'border-black';
  const dashedBorder = isCrimson ? 'border-[#C84B4B]' : 'border-neutral-600';
  const headerBg = isCrimson ? 'bg-[#B00000]' : 'bg-black';
  const highlightRowBg = isCrimson ? 'bg-[#FCEEEE]' : 'bg-neutral-100';

  const MastheadBlock = () => (
    <header className="text-center space-y-1">
      <h1
        className={`font-anek-malayalam text-4xl sm:text-5xl font-extrabold uppercase tracking-wide leading-tight ${accentText}`}
      >
        {festHeading.trim() || settings.festName}
      </h1>
      {(festMotto.trim() || settings.tagline) && (
        <h2
          className={`font-anek-malayalam text-xs sm:text-sm font-semibold uppercase tracking-widest leading-snug max-w-2xl mx-auto ${accentText}`}
        >
          {festMotto.trim() || settings.tagline}
        </h2>
      )}
      {docLabel.trim() && (
        <p
          className={`font-anek-malayalam text-lg sm:text-xl font-bold uppercase tracking-wide leading-snug pt-1 ${accentText}`}
        >
          {docLabel.trim()}
        </p>
      )}
      {includeAsOfDate && (
        <p className="font-serif italic text-[11px] text-neutral-600 pt-0.5">
          As of {asOfLabel} · {results.length} Published {results.length === 1 ? 'Result' : 'Results'} ·{' '}
          {scoringBasis === 'individual' ? 'Toppers: Individual Only' : 'Toppers: Individual + Group'}
        </p>
      )}
    </header>
  );

  const SignatureBlock = () =>
    includeSignatures ? (
      <div className="print-break-inside-avoid pt-10 grid grid-cols-3 gap-6 text-center">
        {['Tabulation Officer', 'Festival Director', 'Principal / Chair'].map((roleTitle) => (
          <div key={roleTitle} className="space-y-1.5">
            <div className={`h-6 border-b ${accentBorder}`} />
            <p className={`text-[10px] font-bold uppercase tracking-[0.12em] ${accentText}`}>
              {roleTitle}
            </p>
          </div>
        ))}
      </div>
    ) : null;

  const renderTeamTable = (
    pillTitle: string,
    rows: {
      key: string;
      rank: number;
      teamName: string;
      teamCode: string;
      extraCols?: number[];
      indPts: number;
      grpPts: number;
      medals: string;
      gradeA: number;
      totalPts: number;
    }[],
    extraHeaders: string[]
  ) => (
    <section key={pillTitle} className="space-y-3 print-break-inside-avoid">
      <div className="flex justify-center">
        <span
          className={`inline-block rounded-full border ${accentBorder} px-6 py-0.5 text-xs sm:text-sm font-bold uppercase text-center ${accentText}`}
        >
          {pillTitle}
        </span>
      </div>

      <div className="overflow-x-auto">
        {(() => {
          const colDefs = buildTeamColDefs(extraHeaders);
          const hiddenKeys = hiddenTeamCols.filter((k) => colDefs.some((d) => d.key === k));
          const cols = computePdfColumns(colDefs, hiddenKeys, 0, 100);
          return (
            <table className={`w-full border-collapse border-2 ${accentBorder} text-xs text-neutral-900`}>
              <thead>
                <tr className={`${headerBg} text-white font-bold`}>
                  {cols.map((col) => (
                    <th
                      key={col.key}
                      style={{ width: `${col.percent}%` }}
                      className={`py-2 ${col.key === 'team' ? 'px-2.5' : col.key === 'rank' || col.key === 'total' ? 'px-2' : 'px-1.5'} text-center`}
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={cols.length}
                      className="px-3 py-5 text-center italic text-neutral-600"
                    >
                      No points recorded in this category yet.
                    </td>
                  </tr>
                ) : (
                  rows.map((row, idx) => {
                    const isLast = idx === rows.length - 1;
                    const rowBorderB = isLast ? '' : `border-b border-dashed ${dashedBorder}`;
                    return (
                      <tr
                        key={row.key}
                        className={`print-break-inside-avoid ${
                          row.rank === 1 && row.totalPts > 0 ? highlightRowBg : 'bg-white'
                        }`}
                      >
                        {cols.map((col, cIdx) => {
                          const rightBorder =
                            cIdx < cols.length - 1 ? `border-r border-dashed ${dashedBorder}` : '';
                          if (col.key.startsWith('ext:')) {
                            const eIdx = Number(col.key.slice(4));
                            return (
                              <td
                                key={col.key}
                                className={`py-2 px-1.5 text-center tabular-nums ${rightBorder} ${rowBorderB}`}
                              >
                                {(row.extraCols || [])[eIdx] ?? 0}
                              </td>
                            );
                          }
                          switch (col.key) {
                            case 'rank':
                              return (
                                <td
                                  key={col.key}
                                  className={`py-2 px-2 text-center font-bold ${rightBorder} ${rowBorderB}`}
                                >
                                  #{row.rank}
                                </td>
                              );
                            case 'team':
                              return (
                                <td
                                  key={col.key}
                                  className={`py-2 px-2.5 text-left font-bold uppercase ${rightBorder} ${rowBorderB}`}
                                >
                                  {row.teamName}{' '}
                                  <span className="font-normal text-[10.5px] text-neutral-600">
                                    ({row.teamCode})
                                  </span>
                                </td>
                              );
                            case 'ind':
                              return (
                                <td
                                  key={col.key}
                                  className={`py-2 px-1.5 text-center tabular-nums ${rightBorder} ${rowBorderB}`}
                                >
                                  {row.indPts}
                                </td>
                              );
                            case 'grp':
                              return (
                                <td
                                  key={col.key}
                                  className={`py-2 px-1.5 text-center tabular-nums ${rightBorder} ${rowBorderB}`}
                                >
                                  {row.grpPts}
                                </td>
                              );
                            case 'medals':
                              return (
                                <td
                                  key={col.key}
                                  className={`py-2 px-1.5 text-center tabular-nums ${rightBorder} ${rowBorderB}`}
                                >
                                  {row.medals}
                                </td>
                              );
                            case 'gradeA':
                              return (
                                <td
                                  key={col.key}
                                  className={`py-2 px-1.5 text-center tabular-nums ${rightBorder} ${rowBorderB}`}
                                >
                                  {row.gradeA}
                                </td>
                              );
                            case 'total':
                              return (
                                <td
                                  key={col.key}
                                  className={`py-2 px-2 text-center font-bold text-sm tabular-nums ${accentText} ${rightBorder} ${rowBorderB}`}
                                >
                                  {row.totalPts}
                                </td>
                              );
                            default:
                              return null;
                          }
                        })}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          );
        })()}
      </div>
    </section>
  );

  const renderToppersTable = (
    pillTitle: string,
    metaLine: string,
    rows: TopperRow[]
  ) => (
    <section key={pillTitle} className="space-y-2.5 print-break-inside-avoid">
      <div className="flex flex-col items-center gap-1">
        <span
          className={`inline-block rounded-full border ${accentBorder} px-6 py-0.5 text-xs sm:text-sm font-bold uppercase text-center ${accentText}`}
        >
          {pillTitle}
        </span>
        <p className="text-[11px] italic text-neutral-600 text-center">{metaLine}</p>
      </div>

      <div className="overflow-x-auto">
        {(() => {
          const cols = computePdfColumns(TOPPER_COLUMNS, hiddenTopperCols, 0, 100);
          return (
            <table className={`w-full border-collapse border-2 ${accentBorder} text-xs text-neutral-900`}>
              <thead>
                <tr className={`${headerBg} text-white font-bold`}>
                  {cols.map((col) => (
                    <th
                      key={col.key}
                      style={{ width: `${col.percent}%` }}
                      className={`py-2 ${col.key === 'name' ? 'px-2.5' : col.key === 'items' || col.key === 'medals' || col.key === 'gradeA' ? 'px-1.5' : 'px-2'} text-center`}
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={cols.length} className="px-3 py-5 text-center italic text-neutral-600">
                      No ranked toppers in this category yet.
                    </td>
                  </tr>
                ) : (
                  rows.map((row, idx) => {
                    const isLast = idx === rows.length - 1;
                    const rowBorderB = isLast ? '' : `border-b border-dashed ${dashedBorder}`;
                    return (
                      <tr
                        key={`${pillTitle}-${row.candidate.id}`}
                        className={`print-break-inside-avoid ${
                          row.rank === 1 && row.totalPoints > 0 ? highlightRowBg : 'bg-white'
                        }`}
                      >
                        {cols.map((col, cIdx) => {
                          const rightBorder =
                            cIdx < cols.length - 1 ? `border-r border-dashed ${dashedBorder}` : '';
                          switch (col.key) {
                            case 'rank':
                              return (
                                <td
                                  key={col.key}
                                  className={`py-2 px-2 text-center font-bold ${rightBorder} ${rowBorderB}`}
                                >
                                  {row.isTied ? `#${row.rank}*` : `#${row.rank}`}
                                </td>
                              );
                            case 'chest':
                              return (
                                <td
                                  key={col.key}
                                  className={`py-2 px-2 text-center font-mono text-[11px] uppercase ${rightBorder} ${rowBorderB}`}
                                >
                                  {row.candidate.chestNumber}
                                </td>
                              );
                            case 'name':
                              return (
                                <td
                                  key={col.key}
                                  className={`py-2 px-2.5 text-left font-bold uppercase ${rightBorder} ${rowBorderB}`}
                                >
                                  {row.candidate.name}
                                </td>
                              );
                            case 'team':
                              return (
                                <td
                                  key={col.key}
                                  className={`py-2 px-2 text-center text-[11px] uppercase ${rightBorder} ${rowBorderB}`}
                                >
                                  {row.teamName}{' '}
                                  <span className="text-[10px] text-neutral-600">({row.teamCode})</span>
                                </td>
                              );
                            case 'items':
                              return (
                                <td
                                  key={col.key}
                                  className={`py-2 px-1.5 text-center tabular-nums ${rightBorder} ${rowBorderB}`}
                                >
                                  {row.eventCount}
                                </td>
                              );
                            case 'medals':
                              return (
                                <td
                                  key={col.key}
                                  className={`py-2 px-1.5 text-center tabular-nums ${rightBorder} ${rowBorderB}`}
                                >
                                  {row.firstPlaces}/{row.secondPlaces}/{row.thirdPlaces}
                                </td>
                              );
                            case 'gradeA':
                              return (
                                <td
                                  key={col.key}
                                  className={`py-2 px-1.5 text-center tabular-nums ${rightBorder} ${rowBorderB}`}
                                >
                                  {row.gradeACount}
                                </td>
                              );
                            case 'points':
                              return (
                                <td
                                  key={col.key}
                                  className={`py-2 px-2 text-center font-bold text-sm tabular-nums ${accentText} ${rightBorder} ${rowBorderB}`}
                                >
                                  {row.totalPoints}
                                </td>
                              );
                          }
                        })}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          );
        })()}
      </div>
    </section>
  );

  // Build preview sheets (respecting separatePagesByCategory)
  const previewSheets: { key: string; label: string; content: ReactNode }[] = [];

  if (hasPrintableData) {
    if (separatePagesByCategory) {
      if (showTeams) {
        previewSheets.push({
          key: 'team-overall',
          label: 'Overall Team Leaderboard',
          content: renderTeamTable(
            'OVERALL TEAM LEADERBOARD',
            overallTeamStandings.map((r) => ({
              key: r.team.id,
              rank: r.rank,
              teamName: r.team.name,
              teamCode: r.team.code,
              extraCols: overallBreakdownCols.map((b) => r.bucketPoints[b] || 0),
              indPts: r.individualPoints,
              grpPts: r.groupPoints,
              medals: `${r.goldCount}/${r.silverCount}/${r.bronzeCount}`,
              gradeA: r.gradeACount,
              totalPts: r.totalPoints,
            })),
            overallBreakdownCols
          ),
        });

        if (includeTeamByCategory) {
          visibleTeamCategoryGroups.forEach((g) => {
            previewSheets.push({
              key: `team-${g.bucket}`,
              label: `Team · ${g.label}`,
              content: renderTeamTable(
                `TEAM LEADERBOARD — ${g.label.toUpperCase()}`,
                g.standings.map((r) => ({
                  key: `${g.bucket}-${r.team.id}`,
                  rank: r.rank,
                  teamName: r.team.name,
                  teamCode: r.team.code,
                  indPts: r.individualPoints,
                  grpPts: r.groupPoints,
                  medals: `${r.goldCount}/${r.silverCount}/${r.bronzeCount}`,
                  gradeA: r.gradeACount,
                  totalPts: r.totalPoints,
                })),
                []
              ),
            });
          });
        }
      }

      if (showToppers) {
        visibleTopperCategoryGroups.forEach((g) => {
          const topLabel = topLimit > 0 ? `Top ${topLimit}` : 'All Ranked';
          const metaLine = `${topLabel} of ${g.totalRanked} Ranked · Basis: ${
            scoringBasis === 'individual' ? 'Individual Events Only' : 'Individual + Group Events'
          }${g.rows.some((r) => r.isTied) ? ' · * Tied points' : ''}`;
          previewSheets.push({
            key: `toppers-${g.bucket}`,
            label: `Toppers · ${g.label}`,
            content: renderToppersTable(`CURRENT TOPPERS — ${g.label.toUpperCase()}`, metaLine, g.rows),
          });
        });
      }
    } else {
      previewSheets.push({
        key: 'combined-single-flow',
        label: 'Combined Report',
        content: (
          <div className="space-y-8">
            {showTeams &&
              renderTeamTable(
                'OVERALL TEAM LEADERBOARD',
                overallTeamStandings.map((r) => ({
                  key: r.team.id,
                  rank: r.rank,
                  teamName: r.team.name,
                  teamCode: r.team.code,
                  extraCols: overallBreakdownCols.map((b) => r.bucketPoints[b] || 0),
                  indPts: r.individualPoints,
                  grpPts: r.groupPoints,
                  medals: `${r.goldCount}/${r.silverCount}/${r.bronzeCount}`,
                  gradeA: r.gradeACount,
                  totalPts: r.totalPoints,
                })),
                overallBreakdownCols
              )}

            {showTeams &&
              includeTeamByCategory &&
              visibleTeamCategoryGroups.map((g) =>
                renderTeamTable(
                  `TEAM LEADERBOARD — ${g.label.toUpperCase()}`,
                  g.standings.map((r) => ({
                    key: `${g.bucket}-${r.team.id}`,
                    rank: r.rank,
                    teamName: r.team.name,
                    teamCode: r.team.code,
                    indPts: r.individualPoints,
                    grpPts: r.groupPoints,
                    medals: `${r.goldCount}/${r.silverCount}/${r.bronzeCount}`,
                    gradeA: r.gradeACount,
                    totalPts: r.totalPoints,
                  })),
                  []
                )
              )}

            {showToppers &&
              visibleTopperCategoryGroups.map((g) => {
                const topLabel = topLimit > 0 ? `Top ${topLimit}` : 'All Ranked';
                const metaLine = `${topLabel} of ${g.totalRanked} Ranked · Basis: ${
                  scoringBasis === 'individual' ? 'Individual Events Only' : 'Individual + Group Events'
                }${g.rows.some((r) => r.isTied) ? ' · * Tied points' : ''}`;
                return renderToppersTable(
                  `CURRENT TOPPERS — ${g.label.toUpperCase()}`,
                  metaLine,
                  g.rows
                );
              })}
          </div>
        ),
      });
    }
  }

  return (
    <div className="space-y-6">
      {/* Controls Toolbar (Hidden on Print) */}
      <div className={`no-print ${CARD_CLS} p-5 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Print Current Toppers &amp; Team Leaderboard (A4 Portrait)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Export live standings by category and overall — matching your festival masthead in Crimson or B&amp;W.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isExporting || !hasPrintableData}
              onClick={handleDownloadPdf}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-40 ${
                isCrimson ? 'bg-[#B00000] hover:bg-[#8E0000]' : 'bg-slate-900 hover:bg-black'
              }`}
            >
              <Download className="h-4 w-4" />
              <span>{isExporting ? 'Generating PDF...' : 'Download Standings PDF'}</span>
            </button>
            <button
              type="button"
              disabled={!hasPrintableData}
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-900 bg-white px-4 py-2.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-40"
            >
              <Printer className="h-4 w-4" />
              <span>Print A4 Portrait</span>
            </button>
          </div>
        </div>

        {/* Report Selector */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center rounded-lg border border-slate-200 bg-slate-50 p-1">
            {(
              [
                { id: 'both', label: 'Combined (Leaderboard + Toppers)', icon: Award },
                { id: 'teams', label: 'Team Leaderboard', icon: Users },
                { id: 'toppers', label: 'Category Toppers', icon: Trophy },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = reportMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleModeChange(opt.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    active ? 'bg-slate-900 text-white font-semibold' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setPdfTheme('crimson')}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                isCrimson ? 'bg-[#B00000] text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Crimson
            </button>
            <button
              type="button"
              onClick={() => setPdfTheme('bw')}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                !isCrimson ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              B&amp;W
            </button>
          </div>
        </div>

        {/* Masthead Inputs */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              H1 — Fest Name (Anek Malayalam)
            </label>
            <input
              type="text"
              maxLength={120}
              value={festHeading}
              onChange={(e) => setFestHeading(e.target.value)}
              className={`w-full ${INPUT_CLS}`}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              H2 — Motto (Anek Malayalam)
            </label>
            <input
              type="text"
              maxLength={180}
              value={festMotto}
              onChange={(e) => setFestMotto(e.target.value)}
              className={`w-full ${INPUT_CLS}`}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Document Label (Anek Malayalam)
            </label>
            <input
              type="text"
              maxLength={80}
              value={docLabel}
              onChange={(e) => setDocLabel(e.target.value)}
              className={`w-full ${INPUT_CLS}`}
            />
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Group Categories By</label>
            <select
              value={groupBy}
              onChange={(e) => handleGroupByChange(e.target.value as GroupByMode)}
              className={`w-full ${INPUT_CLS}`}
            >
              <option value="section">Sections (Junior / Senior / General)</option>
              <option value="discipline">Disciplines / Areas ({settings.categories.join(', ')})</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Category Filter</label>
            <select
              value={selectedBucket}
              onChange={(e) => setSelectedBucket(e.target.value)}
              className={`w-full ${INPUT_CLS}`}
            >
              <option value="ALL">All Categories ({availableBuckets.length})</option>
              {availableBuckets.map((b) => (
                <option key={b} value={b}>
                  {formatBucketLabel(b, groupBy)}
                </option>
              ))}
            </select>
          </div>

          {showToppers && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Toppers Per Category
                </label>
                <select
                  value={topLimit}
                  onChange={(e) => setTopLimit(Number(e.target.value))}
                  className={`w-full ${INPUT_CLS}`}
                >
                  <option value={3}>Top 3</option>
                  <option value={5}>Top 5</option>
                  <option value={10}>Top 10</option>
                  <option value={0}>All Ranked</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Toppers Points Basis
                </label>
                <select
                  value={scoringBasis}
                  onChange={(e) => setScoringBasis(e.target.value as ScoringBasis)}
                  className={`w-full ${INPUT_CLS}`}
                >
                  <option value="individual">Individual Events Only</option>
                  <option value="all">Individual + Group Events</option>
                </select>
              </div>
            </>
          )}
        </div>

        {/* Display Checkboxes */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1">
          {showTeams && (
            <>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeOverallBreakdown}
                  onChange={(e) => setIncludeOverallBreakdown(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                />
                <span>Show Category Columns in Overall Team Table</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeTeamByCategory}
                  onChange={(e) => setIncludeTeamByCategory(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                />
                <span>Include Separate Team Table per Category</span>
              </label>
            </>
          )}
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={separatePagesByCategory}
              onChange={(e) => setSeparatePagesByCategory(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-slate-900"
            />
            <span>Separate A4 Page per Section / Category</span>
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={includeAsOfDate}
              onChange={(e) => setIncludeAsOfDate(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-slate-900"
            />
            <span>Show Timestamp (&ldquo;As of&rdquo;)</span>
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={includeSignatures}
              onChange={(e) => setIncludeSignatures(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-slate-900"
            />
            <span>Include Signature Lines</span>
          </label>
        </div>

        {(showTeams || showToppers) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            {showTeams && (
              <PdfColumnSelector
                label="Team Leaderboard Columns (click × to delete)"
                columns={TEAM_COLUMNS}
                hiddenKeys={hiddenTeamCols}
                onToggle={handleToggleTeamCol}
                onReset={() => setHiddenTeamCols([])}
              />
            )}
            {showToppers && (
              <PdfColumnSelector
                label="Category Toppers Columns (click × to delete)"
                columns={TOPPER_COLUMNS}
                hiddenKeys={hiddenTopperCols}
                onToggle={handleToggleTopperCol}
                onReset={() => setHiddenTopperCols([])}
              />
            )}
          </div>
        )}
      </div>

      {/* LIVE A4 PORTRAIT PREVIEW & PRINT SHEETS */}
      {!hasPrintableData ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white py-14 text-center">
          <FileText className="mx-auto h-7 w-7 text-slate-400" />
          <p className="mt-2 text-sm font-bold uppercase tracking-wider text-slate-700">
            No Standings Available Yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Publish at least one programme result to preview and print current toppers and team leaderboards.
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-8 print:block print:gap-0">
          {previewSheets.map((sheet, idx) => {
            const isLast = idx === previewSheets.length - 1;
            return (
              <article
                key={sheet.key}
                aria-label={`A4 Portrait Standings — ${sheet.label}`}
                className={`print-only-sheet ${isCrimson ? 'print-preserve-color ' : ''}${
                  idx > 0 ? 'print-page-break ' : ''
                }relative w-full max-w-[794px] bg-white shadow-xl border border-slate-300 px-5 py-8 sm:px-8 sm:py-10 print:shadow-none print:border-0 print:px-3 print:py-4 font-serif`}
              >
                <span className="no-print absolute top-3 right-4 font-sans text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Page {idx + 1} of {previewSheets.length} · {sheet.label}
                </span>

                <div className="space-y-6">
                  <MastheadBlock />
                  {sheet.content}
                  {isLast && <SignatureBlock />}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
