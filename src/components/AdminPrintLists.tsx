import { useEffect, useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import { Download, FileText, Printer } from 'lucide-react';
import { useFestival } from '../context/FestivalContext';
import { useToast } from '../context/ToastContext';
import { drawAnekMalayalamMasthead } from '../lib/pdfMastheadFont';
import {
  PdfColumnSelector,
  computePdfColumns,
  toggleHiddenPdfColumn,
  type PdfColumnDef,
} from './PdfColumnSelector';
import type { Candidate, ItemType, Program, Registration, Team } from '../types/festival';

type ProgramListColKey = 'no' | 'code' | 'name' | 'format' | 'quota';
type MemberListColKey = 'no' | 'chest' | 'name';
type ContestantListColKey = 'no' | 'chest' | 'name' | 'team' | 'category' | 'remarks';

const PROGRAM_LIST_COLUMNS: readonly PdfColumnDef<ProgramListColKey>[] = [
  { key: 'no', label: 'No.', weight: 15 },
  { key: 'code', label: 'Code', weight: 22 },
  { key: 'name', label: 'Programme Name', weight: 78 },
  { key: 'format', label: 'Format / Area', weight: 34 },
  { key: 'quota', label: 'Quota', weight: 35 },
];

const MEMBER_LIST_COLUMNS: readonly PdfColumnDef<MemberListColKey>[] = [
  { key: 'no', label: 'No.', weight: 11 },
  { key: 'chest', label: 'Chest No.', weight: 22 },
  { key: 'name', label: 'Candidate Name', weight: 59 },
];

const CONTESTANT_LIST_COLUMNS: readonly PdfColumnDef<ContestantListColKey>[] = [
  { key: 'no', label: 'No.', weight: 11 },
  { key: 'chest', label: 'Chest No.', weight: 25 },
  { key: 'name', label: 'Candidate Name(s)', weight: 58 },
  { key: 'team', label: 'Team Name', weight: 36 },
  { key: 'category', label: 'Category', weight: 28 },
  { key: 'remarks', label: 'Sign / Remarks', weight: 28 },
];

const INPUT_CLS =
  'rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:outline-none';
const CARD_CLS = 'rounded-xl border border-slate-200 bg-white shadow-xs';

interface AdminPrintListsProps {
  mode: 'programs' | 'members' | 'program-contestants';
  initialProgramId?: string;
}

const SECTION_ORDER_RANK = (sec: string): number => {
  const norm = (sec || 'General').trim().toLowerCase();
  if (norm === 'junior') return 0;
  if (norm === 'senior') return 1;
  if (norm === 'general') return 2;
  return 3;
};

const formatSectionCategoryLabel = (sec: string): string => {
  const clean = (sec || 'General').trim() || 'General';
  return /category$/i.test(clean) ? clean : `${clean} Category`;
};

const isGeneralSection = (sec?: string): boolean =>
  ((sec || 'General').trim() || 'General').toLowerCase() === 'general';

const formatProgramQuotaText = (prog: Program): string => {
  if (!isGeneralSection(prog.section)) {
    return String(prog.maxParticipantsPerTeam);
  }
  return prog.itemType === 'Group'
    ? `MAX ${prog.maxParticipantsPerTeam}/TEAM · ${prog.groupSize} MEM`
    : `MAX ${prog.maxParticipantsPerTeam}/TEAM`;
};

export function AdminPrintLists({ mode, initialProgramId }: AdminPrintListsProps) {
  const { settings, programs, teams, candidates, registrations } = useFestival();
  const { notify } = useToast();

  const isPrograms = mode === 'programs';
  const isProgramContestants = mode === 'program-contestants';

  // Shared print masthead controls
  const [festHeading, setFestHeading] = useState(settings.festName);
  const [festMotto, setFestMotto] = useState(settings.tagline);
  const [docLabel, setDocLabel] = useState(
    isPrograms
      ? 'PROGRAMME LIST'
      : isProgramContestants
        ? 'PROGRAMME CONTESTANTS LIST'
        : 'CANDIDATES LIST'
  );
  const [pdfTheme, setPdfTheme] = useState<'crimson' | 'bw'>('crimson');
  const [includeSignatures, setIncludeSignatures] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Programs print filters
  const [progSection, setProgSection] = useState<string>('ALL');
  const [progCategory, setProgCategory] = useState<string>('ALL');
  const [progType, setProgType] = useState<'ALL' | ItemType>('ALL');
  const [separatePagesBySection, setSeparatePagesBySection] = useState(true);
  const [groupProgramsByCategory, setGroupProgramsByCategory] = useState(false);
  const [includeProgramRules, setIncludeProgramRules] = useState(true);

  // Team members print filters
  const [selectedTeamId, setSelectedTeamId] = useState<string>('ALL');
  const [selectedSection, setSelectedSection] = useState<string>('ALL');
  const [memberSort, setMemberSort] = useState<'chest' | 'name'>('chest');

  // Program contestants print filters
  const [selectedContestantProgramId, setSelectedContestantProgramId] = useState<string>(
    initialProgramId || 'ALL'
  );
  const [contestantSection, setContestantSection] = useState<string>('ALL');
  const [contestantCategory, setContestantCategory] = useState<string>('ALL');
  const [contestantTeamId, setContestantTeamId] = useState<string>('ALL');
  const [contestantSort, setContestantSort] = useState<'team' | 'chest' | 'name'>('team');
  const [separatePagesByProgram, setSeparatePagesByProgram] = useState(true);
  const [includeEmptyPrograms, setIncludeEmptyPrograms] = useState(false);
  const [includeRemarksCol, setIncludeRemarksCol] = useState(true);

  // Per-PDF column deletion state
  const [hiddenProgCols, setHiddenProgCols] = useState<ProgramListColKey[]>([]);
  const [hiddenMemberCols, setHiddenMemberCols] = useState<MemberListColKey[]>([]);
  const [hiddenContestantCols, setHiddenContestantCols] = useState<ContestantListColKey[]>([]);

  const effectiveHiddenProgCols = useMemo(() => {
    const next = new Set<ProgramListColKey>(hiddenProgCols);
    if (!includeProgramRules) next.add('quota');
    else next.delete('quota');
    if (next.size >= PROGRAM_LIST_COLUMNS.length) {
      return Array.from(next).slice(0, PROGRAM_LIST_COLUMNS.length - 1);
    }
    return Array.from(next);
  }, [hiddenProgCols, includeProgramRules]);

  const effectiveHiddenContestantCols = useMemo(() => {
    const next = new Set<ContestantListColKey>(hiddenContestantCols);
    if (!includeRemarksCol) next.add('remarks');
    else next.delete('remarks');
    if (next.size >= CONTESTANT_LIST_COLUMNS.length) {
      return Array.from(next).slice(0, CONTESTANT_LIST_COLUMNS.length - 1);
    }
    return Array.from(next);
  }, [hiddenContestantCols, includeRemarksCol]);

  const handleToggleProgCol = (key: ProgramListColKey) => {
    if (key === 'quota') {
      const nextShow = !includeProgramRules;
      if (!nextShow && PROGRAM_LIST_COLUMNS.length - effectiveHiddenProgCols.length <= 1) {
        notify('At least one column must remain visible.', 'warning');
        return;
      }
      setIncludeProgramRules(nextShow);
      return;
    }
    setHiddenProgCols((prev) => {
      const currentEffective = Array.from(
        new Set<ProgramListColKey>([...prev, ...(!includeProgramRules ? (['quota'] as const) : [])])
      );
      const { next, blocked } = toggleHiddenPdfColumn(currentEffective, key, PROGRAM_LIST_COLUMNS.length);
      if (blocked) {
        notify('At least one column must remain visible.', 'warning');
        return prev;
      }
      return next.filter((k) => k !== 'quota');
    });
  };

  const handleToggleMemberCol = (key: MemberListColKey) => {
    setHiddenMemberCols((prev) => {
      const { next, blocked } = toggleHiddenPdfColumn(prev, key, MEMBER_LIST_COLUMNS.length);
      if (blocked) notify('At least one column must remain visible.', 'warning');
      return next;
    });
  };

  const handleToggleContestantCol = (key: ContestantListColKey) => {
    if (key === 'remarks') {
      const nextShow = !includeRemarksCol;
      if (!nextShow && CONTESTANT_LIST_COLUMNS.length - effectiveHiddenContestantCols.length <= 1) {
        notify('At least one column must remain visible.', 'warning');
        return;
      }
      setIncludeRemarksCol(nextShow);
      return;
    }
    setHiddenContestantCols((prev) => {
      const currentEffective = Array.from(
        new Set<ContestantListColKey>([...prev, ...(!includeRemarksCol ? (['remarks'] as const) : [])])
      );
      const { next, blocked } = toggleHiddenPdfColumn(
        currentEffective,
        key,
        CONTESTANT_LIST_COLUMNS.length
      );
      if (blocked) {
        notify('At least one column must remain visible.', 'warning');
        return prev;
      }
      return next.filter((k) => k !== 'remarks');
    });
  };

  const previewProgCols = useMemo(
    () => computePdfColumns(PROGRAM_LIST_COLUMNS, effectiveHiddenProgCols, 0, 100),
    [effectiveHiddenProgCols]
  );

  const previewMemberCols = useMemo(
    () => computePdfColumns(MEMBER_LIST_COLUMNS, hiddenMemberCols, 0, 100),
    [hiddenMemberCols]
  );

  const previewContestantCols = useMemo(
    () => computePdfColumns(CONTESTANT_LIST_COLUMNS, effectiveHiddenContestantCols, 0, 100),
    [effectiveHiddenContestantCols]
  );

  useEffect(() => {
    if (isProgramContestants && initialProgramId) {
      setSelectedContestantProgramId(initialProgramId);
    }
  }, [isProgramContestants, initialProgramId]);

  const isCrimson = pdfTheme === 'crimson';

  // Ordered sections: Junior -> Senior -> General -> custom sections alphabetically
  const orderedProgramSections = useMemo(() => {
    const set = new Set<string>(settings.sections);
    for (const p of programs) {
      set.add((p.section || 'General').trim() || 'General');
    }
    return Array.from(set).sort((a, b) => {
      const ra = SECTION_ORDER_RANK(a);
      const rb = SECTION_ORDER_RANK(b);
      if (ra !== rb) return ra - rb;
      return a.localeCompare(b);
    });
  }, [settings.sections, programs]);

  // Filtered Programs (strictly ordered Junior -> Senior -> General -> custom, then Discipline, then Name)
  const filteredPrograms = useMemo(() => {
    return programs
      .filter((p) => {
        const sec = (p.section || 'General').trim() || 'General';
        if (progSection !== 'ALL' && sec !== progSection) return false;
        if (progCategory !== 'ALL' && p.category !== progCategory) return false;
        if (progType !== 'ALL' && p.itemType !== progType) return false;
        return true;
      })
      .sort((a, b) => {
        const secA = (a.section || 'General').trim() || 'General';
        const secB = (b.section || 'General').trim() || 'General';
        const rankDiff = SECTION_ORDER_RANK(secA) - SECTION_ORDER_RANK(secB);
        if (rankDiff !== 0) return rankDiff;
        const secNameDiff = secA.localeCompare(secB);
        if (secNameDiff !== 0) return secNameDiff;
        const catCmp = a.category.localeCompare(b.category);
        if (catCmp !== 0) return catCmp;
        return a.name.localeCompare(b.name);
      });
  }, [programs, progSection, progCategory, progType]);

  // Grouped by Section (Junior -> Senior -> General -> custom), with optional Discipline sub-groups
  const sectionProgramGroups = useMemo(() => {
    const secMap = new Map<string, Program[]>();
    for (const p of filteredPrograms) {
      const sec = (p.section || 'General').trim() || 'General';
      const list = secMap.get(sec) || [];
      list.push(p);
      secMap.set(sec, list);
    }

    const sortedSections = Array.from(secMap.entries()).sort(([a], [b]) => {
      const rankDiff = SECTION_ORDER_RANK(a) - SECTION_ORDER_RANK(b);
      if (rankDiff !== 0) return rankDiff;
      return a.localeCompare(b);
    });

    return sortedSections.map(([section, items]) => {
      let subGroups: [string, Program[]][];
      if (!groupProgramsByCategory) {
        subGroups = [['', items]];
      } else {
        const catMap = new Map<string, Program[]>();
        for (const p of items) {
          const catList = catMap.get(p.category) || [];
          catList.push(p);
          catMap.set(p.category, catList);
        }
        subGroups = Array.from(catMap.entries()).sort(([a], [b]) => a.localeCompare(b));
      }
      return {
        section,
        label: formatSectionCategoryLabel(section),
        items,
        subGroups,
      };
    });
  }, [filteredPrograms, groupProgramsByCategory]);

  // Filtered Team Members grouped by Team
  const groupedMembers = useMemo(() => {
    const visibleTeams = (selectedTeamId === 'ALL' ? teams : teams.filter((t) => t.id === selectedTeamId))
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name));

    const result: { team: Team; members: Candidate[] }[] = [];
    for (const team of visibleTeams) {
      const members = candidates
        .filter((c) => {
          if (c.teamId !== team.id) return false;
          if (selectedSection !== 'ALL' && c.section !== selectedSection) return false;
          return true;
        })
        .sort((a, b) =>
          memberSort === 'chest'
            ? a.chestNumber.localeCompare(b.chestNumber, undefined, { numeric: true })
            : a.name.localeCompare(b.name)
        );
      if (members.length > 0 || selectedTeamId !== 'ALL') {
        result.push({ team, members });
      }
    }
    return result;
  }, [teams, candidates, selectedTeamId, selectedSection, memberSort]);

  // Group teams into pairs for 2-teams-per-page vertical half-by-half layout
  const teamPairs = useMemo(() => {
    const pairs: { team: Team; members: Candidate[] }[][] = [];
    for (let i = 0; i < groupedMembers.length; i += 2) {
      pairs.push(groupedMembers.slice(i, i + 2));
    }
    return pairs;
  }, [groupedMembers]);

  const totalPrintedMembers = useMemo(
    () => groupedMembers.reduce((sum, g) => sum + g.members.length, 0),
    [groupedMembers]
  );

  // Sorted programs for Program Contestants selector
  const sortedAllPrograms = useMemo(() => {
    return programs.slice().sort((a, b) => {
      const secA = (a.section || 'General').trim() || 'General';
      const secB = (b.section || 'General').trim() || 'General';
      const rankDiff = SECTION_ORDER_RANK(secA) - SECTION_ORDER_RANK(secB);
      if (rankDiff !== 0) return rankDiff;
      const catCmp = a.category.localeCompare(b.category);
      if (catCmp !== 0) return catCmp;
      return a.name.localeCompare(b.name);
    });
  }, [programs]);

  const teamLookup = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);

  // Per-program contestant lists with explicit Team Name and Category info
  const programContestantGroups = useMemo(() => {
    const deriveCode = (prog: Program, idx: number) => {
      const secPrefix = ((prog.section || 'General').replace(/[^a-zA-Z]/g, '').toUpperCase()[0] || 'G');
      const catPrefix = ((prog.category || 'P').replace(/[^a-zA-Z]/g, '').toUpperCase()[0] || 'P');
      return `${secPrefix}${catPrefix}${String(idx + 1).padStart(2, '0')}`;
    };

    const codeById = new Map<string, string>();
    const secCounters = new Map<string, number>();
    sortedAllPrograms.forEach((p) => {
      const sec = (p.section || 'General').trim() || 'General';
      const count = secCounters.get(sec) || 0;
      secCounters.set(sec, count + 1);
      codeById.set(p.id, deriveCode(p, count));
    });

    const filteredList = sortedAllPrograms.filter((p) => {
      if (selectedContestantProgramId !== 'ALL' && p.id !== selectedContestantProgramId) return false;
      const sec = (p.section || 'General').trim() || 'General';
      if (contestantSection !== 'ALL' && sec !== contestantSection) return false;
      if (contestantCategory !== 'ALL' && p.category !== contestantCategory) return false;
      return true;
    });

    const groups: {
      program: Program;
      code: string;
      sectionLabel: string;
      entries: {
        reg: Registration;
        teamName: string;
        teamCode: string;
        categoryLabel: string;
        chestText: string;
        nameText: string;
      }[];
      totalIndividuals: number;
    }[] = [];

    for (const prog of filteredList) {
      const progRegs = registrations
        .filter((r) => {
          if (r.programId !== prog.id) return false;
          if (contestantTeamId !== 'ALL' && r.teamId !== contestantTeamId) return false;
          return true;
        })
        .map((reg) => {
          const team = teamLookup.get(reg.teamId);
          const sec = (prog.section || 'General').trim() || 'General';
          return {
            reg,
            teamName: team?.name || 'Unknown Team',
            teamCode: team?.code || '---',
            categoryLabel: `${sec} · ${prog.category}`,
            chestText: reg.chestNumbers.join(', '),
            nameText: reg.candidateNames.join(', '),
          };
        })
        .sort((a, b) => {
          if (contestantSort === 'team') {
            const teamCmp = a.teamName.localeCompare(b.teamName);
            if (teamCmp !== 0) return teamCmp;
            return a.chestText.localeCompare(b.chestText, undefined, { numeric: true });
          }
          if (contestantSort === 'chest') {
            return a.chestText.localeCompare(b.chestText, undefined, { numeric: true });
          }
          return a.nameText.localeCompare(b.nameText);
        });

      const showEmpty = includeEmptyPrograms || selectedContestantProgramId !== 'ALL';
      if (progRegs.length === 0 && !showEmpty) continue;

      const sec = (prog.section || 'General').trim() || 'General';
      groups.push({
        program: prog,
        code: codeById.get(prog.id) || 'PRG',
        sectionLabel: formatSectionCategoryLabel(sec),
        entries: progRegs,
        totalIndividuals: progRegs.reduce((sum, e) => sum + e.reg.candidateIds.length, 0),
      });
    }

    return groups;
  }, [
    sortedAllPrograms,
    registrations,
    teamLookup,
    selectedContestantProgramId,
    contestantSection,
    contestantCategory,
    contestantTeamId,
    contestantSort,
    includeEmptyPrograms,
  ]);

  const totalContestantEntries = useMemo(
    () => programContestantGroups.reduce((sum, g) => sum + g.entries.length, 0),
    [programContestantGroups]
  );

  // --- Shared Reference-Design Vector PDF Helpers (Matching Schedule.pdf + Anek Malayalam Masthead) ---
  const createReferencePdfContext = (fallbackLabel: string, marginX = 13) => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageW = 210;
    const pageH = 297;
    const contentW = pageW - marginX * 2;
    const bottomLimitY = pageH - 15;

    const primaryRGB: [number, number, number] = isCrimson ? [176, 0, 0] : [0, 0, 0];
    const dashedRGB: [number, number, number] = isCrimson ? [196, 54, 54] : [80, 80, 80];
    const colorHex = isCrimson ? '#B00000' : '#000000';
    const textRGB: [number, number, number] = [18, 18, 18];

    const h1Title = festHeading.trim() || settings.festName;
    const h2Motto = festMotto.trim() || settings.tagline;
    const subtitle = docLabel.trim() || fallbackLabel;

    const setSolid = (width = 0.55) => {
      doc.setLineDashPattern([], 0);
      doc.setDrawColor(...primaryRGB);
      doc.setLineWidth(width);
    };

    const setDashed = () => {
      doc.setDrawColor(...dashedRGB);
      doc.setLineWidth(0.25);
      doc.setLineDashPattern([1.1, 0.9], 0);
    };

    // Drawn ONCE at top of Page 1 in Anek Malayalam font
    const drawTopMasthead = async (): Promise<number> => {
      return drawAnekMalayalamMasthead(doc, {
        h1: h1Title,
        h2: h2Motto,
        label: docLabel.trim() ? subtitle : '',
        pageW,
        contentW,
        startY: 11,
        colorHex,
        primaryRGB,
      });
    };

    const drawSectionPill = (startY: number, label: string, boxX = marginX, boxW = contentW): number => {
      doc.setFont('times', 'normal');
      doc.setFontSize(boxW < 110 ? 9.5 : 11);
      const textW = doc.getTextWidth(label);
      const pillW = Math.min(boxW - 4, Math.max(boxW < 110 ? 54 : 76, textW + 12));
      const pillH = boxW < 110 ? 6.6 : 7.4;
      const pillX = boxX + (boxW - pillW) / 2;
      setSolid(0.32);
      doc.roundedRect(pillX, startY, pillW, pillH, pillH / 2, pillH / 2, 'S');
      doc.setTextColor(...primaryRGB);
      doc.text(label, boxX + boxW / 2, startY + pillH * 0.68, { align: 'center' });
      return startY + pillH + 4.5;
    };

    const drawSignaturesIfEnabled = (currentY: number, sigLabels: string[]) => {
      if (!includeSignatures) return;
      let sy = currentY;
      if (sy > bottomLimitY - 20) {
        doc.addPage();
        sy = 24;
      }
      const sigY = Math.max(sy + 14, bottomLimitY - 10);
      const colW = contentW / sigLabels.length;
      setSolid(0.35);
      doc.setFont('times', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...primaryRGB);
      sigLabels.forEach((label, idx) => {
        const sx = marginX + idx * colW + 7;
        const ex = marginX + (idx + 1) * colW - 7;
        doc.line(sx, sigY, ex, sigY);
        doc.text(label, (sx + ex) / 2, sigY + 4.2, { align: 'center' });
      });
    };

    return {
      doc,
      pageW,
      pageH,
      marginX,
      contentW,
      bottomLimitY,
      primaryRGB,
      textRGB,
      setSolid,
      setDashed,
      drawTopMasthead,
      drawSectionPill,
      drawSignaturesIfEnabled,
    };
  };

  // --- Vector PDF Export: Program_list.pdf (Section-Separated: Junior -> Senior -> General on Separate Pages) ---
  const handleDownloadProgramsPdf = async () => {
    if (filteredPrograms.length === 0) {
      notify('No programs match the selected filters.', 'warning');
      return;
    }
    setIsExporting(true);
    try {
      const ctx = createReferencePdfContext('PROGRAMME LIST', 13);
      const {
        doc,
        marginX,
        contentW,
        bottomLimitY,
        primaryRGB,
        textRGB,
        setSolid,
        setDashed,
        drawTopMasthead,
        drawSectionPill,
        drawSignaturesIfEnabled,
      } = ctx;

      const xRight = marginX + contentW;
      const cols = computePdfColumns(PROGRAM_LIST_COLUMNS, effectiveHiddenProgCols, marginX, contentW);
      const nameCol = cols.find((c) => c.key === 'name');
      const formatCol = cols.find((c) => c.key === 'format');
      const quotaCol = cols.find((c) => c.key === 'quota');

      const drawProgHeader = (startY: number): number => {
        const headerH = 8.2;
        doc.setFillColor(...primaryRGB);
        doc.rect(marginX, startY, contentW, headerH, 'F');
        setSolid(0.55);
        doc.rect(marginX, startY, contentW, headerH, 'S');

        doc.setFont('times', 'bold');
        doc.setFontSize(9.0);
        doc.setTextColor(255, 255, 255);
        cols.forEach((col) => {
          doc.text(col.label, col.x + col.width / 2, startY + 5.4, { align: 'center' });
        });
        return startY + headerH;
      };

      const deriveProgCode = (prog: Program, seqNum: number) => {
        const secPrefix = ((prog.section || 'General').replace(/[^a-zA-Z]/g, '').toUpperCase()[0] || 'G');
        const catPrefix = ((prog.category || 'P').replace(/[^a-zA-Z]/g, '').toUpperCase()[0] || 'P');
        return `${secPrefix}${catPrefix}${String(seqNum).padStart(2, '0')}`;
      };

      let y = 0;

      for (let secIdx = 0; secIdx < sectionProgramGroups.length; secIdx += 1) {
        const secGroup = sectionProgramGroups[secIdx];

        if (separatePagesBySection) {
          if (secIdx > 0) {
            doc.addPage();
          }
          // Fresh Anek Malayalam masthead at top of every section's dedicated page
          y = await drawTopMasthead();
        } else if (secIdx === 0) {
          y = await drawTopMasthead();
        } else {
          y += 9;
          if (y + 34 > bottomLimitY) {
            doc.addPage();
            y = 16;
          }
        }

        const sectionPillTitle = `${secGroup.label} — ${secGroup.items.length} ${
          secGroup.items.length === 1 ? 'Programme' : 'Programmes'
        }`;

        let sectionSeq = 0;

        secGroup.subGroups.forEach(([subLabel, items], subIdx) => {
          const pillLabel = subLabel
            ? `${secGroup.label} · ${subLabel} — ${items.length} ${items.length === 1 ? 'Programme' : 'Programmes'}`
            : sectionPillTitle;

          if (subIdx > 0) {
            y += 7;
            if (y + 30 > bottomLimitY) {
              doc.addPage();
              y = 16;
            }
          }

          y = drawSectionPill(y, pillLabel);
          let tableTopY = y;
          y = drawProgHeader(y);

          const closeTableFrame = (bottomY: number) => {
            setSolid(0.55);
            doc.rect(marginX, tableTopY, contentW, bottomY - tableTopY, 'S');
          };

          items.forEach((prog, idx) => {
            sectionSeq += 1;
            const progCode = deriveProgCode(prog, sectionSeq);

            doc.setFont('times', 'normal');
            doc.setFontSize(8.8);
            const nameLines = nameCol
              ? (doc.splitTextToSize(prog.name.toUpperCase(), Math.max(10, nameCol.width - 4.5)) as string[])
              : [];
            const formatLines = formatCol
              ? [
                  prog.itemType.toUpperCase(),
                  ...((doc.splitTextToSize(prog.category.toUpperCase(), Math.max(10, formatCol.width - 3.5)) as string[]) || []),
                ]
              : [];
            const ruleText = formatProgramQuotaText(prog);
            const ruleLines = quotaCol
              ? (doc.splitTextToSize(ruleText, Math.max(10, quotaCol.width - 4.5)) as string[])
              : [];

            const maxLines = Math.max(nameLines.length, formatLines.length, ruleLines.length, 1);
            const rowH = Math.max(8.2, maxLines * 3.8 + 3.2);

            if (y + rowH > bottomLimitY) {
              closeTableFrame(y);
              doc.addPage();
              const contLabel = subLabel
                ? `${secGroup.label} · ${subLabel} (Continued)`
                : `${secGroup.label} (Continued)`;
              y = drawSectionPill(16, contLabel);
              tableTopY = y;
              y = drawProgHeader(y);
            }

            if (idx > 0) {
              setDashed();
              doc.line(marginX, y, xRight, y);
            }

            setDashed();
            cols.forEach((col, cIdx) => {
              if (cIdx > 0) doc.line(col.x, y, col.x, y + rowH);
            });
            doc.setLineDashPattern([], 0);

            const vMid = y + rowH / 2 + 1.1;

            cols.forEach((col) => {
              switch (col.key) {
                case 'no':
                  doc.setFont('times', 'normal');
                  doc.setFontSize(8.8);
                  doc.setTextColor(...textRGB);
                  doc.text(String(sectionSeq).padStart(2, '0'), col.x + col.width / 2, vMid, { align: 'center' });
                  break;
                case 'code':
                  doc.setFont('times', 'normal');
                  doc.setFontSize(8.8);
                  doc.setTextColor(...textRGB);
                  doc.text(progCode, col.x + col.width / 2, vMid, { align: 'center' });
                  break;
                case 'name': {
                  doc.setFont('times', 'normal');
                  doc.setFontSize(8.8);
                  doc.setTextColor(...textRGB);
                  const nameStartY = y + (rowH - nameLines.length * 3.9) / 2 + 2.9;
                  nameLines.forEach((ln, i) => doc.text(ln, col.x + 2.2, nameStartY + i * 3.9));
                  break;
                }
                case 'format': {
                  const fmtStartY = y + (rowH - formatLines.length * 3.5) / 2 + 2.7;
                  formatLines.forEach((ln, i) => {
                    doc.setFont('times', i === 0 ? 'bold' : 'normal');
                    doc.setFontSize(i === 0 ? 8.1 : 7.4);
                    if (i === 0) {
                      doc.setTextColor(...textRGB);
                    } else {
                      doc.setTextColor(85, 85, 85);
                    }
                    doc.text(ln, col.x + col.width / 2, fmtStartY + i * 3.5, { align: 'center' });
                  });
                  break;
                }
                case 'quota':
                  doc.setTextColor(...textRGB);
                  if (!isGeneralSection(prog.section)) {
                    doc.setFont('times', 'normal');
                    doc.setFontSize(9.0);
                    doc.text(ruleText, col.x + col.width / 2, vMid, { align: 'center' });
                  } else {
                    doc.setFont('times', 'normal');
                    doc.setFontSize(8.0);
                    const ruleStartY = y + (rowH - ruleLines.length * 3.7) / 2 + 2.8;
                    ruleLines.forEach((ln, i) => doc.text(ln, col.x + 2.2, ruleStartY + i * 3.7));
                  }
                  break;
              }
            });

            y += rowH;
          });

          closeTableFrame(y);
        });
      }

      drawSignaturesIfEnabled(y, ['PROGRAMME CONVENER', 'FESTIVAL DIRECTOR', 'PRINCIPAL / CHAIR']);

      doc.save('Program_list.pdf');
      notify(
        separatePagesBySection
          ? 'Downloaded Program_list.pdf (Junior, Senior & General on separate pages)!'
          : 'Downloaded Program_list.pdf!',
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'PDF export failed.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  // --- Vector PDF Export: Candidates List (ONLY No. | Chest No. | Candidate Name, 2 Teams per Page Vertically Half-by-Half) ---
  const handleDownloadMembersPdf = async () => {
    if (totalPrintedMembers === 0) {
      notify('No team members match the selected filters.', 'warning');
      return;
    }
    setIsExporting(true);
    try {
      const ctx = createReferencePdfContext('CANDIDATES LIST', 10);
      const {
        doc,
        pageW,
        marginX,
        contentW,
        bottomLimitY,
        primaryRGB,
        textRGB,
        setSolid,
        setDashed,
        drawTopMasthead,
        drawSectionPill,
        drawSignaturesIfEnabled,
      } = ctx;

      // Vertically half-by-half: Left Half (Team 1) + Right Half (Team 2) side-by-side on each A4 Portrait page
      const gutter = 6; // 6 mm center gap
      const halfW = (contentW - gutter) / 2; // 92 mm each half across 190 mm content width
      const leftX = marginX;
      const rightX = marginX + halfW + gutter;
      const centerLineX = pageW / 2;

      const drawHalfHeader = (boxX: number, startY: number): number => {
        const cols = computePdfColumns(MEMBER_LIST_COLUMNS, hiddenMemberCols, boxX, halfW);
        const headerH = 7.4;
        doc.setFillColor(...primaryRGB);
        doc.rect(boxX, startY, halfW, headerH, 'F');
        setSolid(0.5);
        doc.rect(boxX, startY, halfW, headerH, 'S');

        doc.setFont('times', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(255, 255, 255);
        cols.forEach((col) => {
          doc.text(col.label, col.x + col.width / 2, startY + 4.9, { align: 'center' });
        });
        return startY + headerH;
      };

      // Draw H1, H2, Document Label in Anek Malayalam ONCE at the very top of Page 1
      const page1StartY = await drawTopMasthead();
      let lastBottomY = page1StartY;
      const nameMeasureCol = computePdfColumns(MEMBER_LIST_COLUMNS, hiddenMemberCols, 0, halfW).find(
        (c) => c.key === 'name'
      );

      teamPairs.forEach((pair, pairIdx) => {
        if (pairIdx > 0) {
          doc.addPage();
        }
        const pairStartY = pairIdx === 0 ? page1StartY : 14;

        // Pre-measure rows for left and right teams so both halves paginate smoothly in sync
        const preparedHalves = pair.map(({ team, members }) => {
          const rows = members.map((cand, idx) => {
            doc.setFont('times', 'normal');
            doc.setFontSize(8.3);
            const nameLines = nameMeasureCol
              ? (doc.splitTextToSize(cand.name.toUpperCase(), Math.max(10, nameMeasureCol.width - 3.5)) as string[])
              : [];
            const rowH = Math.max(6.8, Math.max(nameLines.length, 1) * 3.6 + 2.8);
            return {
              num: String(idx + 1).padStart(2, '0'),
              chest: cand.chestNumber.toUpperCase(),
              nameLines,
              rowH,
            };
          });
          return { team, rows, cursor: 0 };
        });

        let isFirstSliceForPair = true;

        while (preparedHalves.some((h) => h.cursor < h.rows.length) || isFirstSliceForPair) {
          if (!isFirstSliceForPair) {
            doc.addPage();
          }
          const sliceTopY = isFirstSliceForPair ? pairStartY : 14;
          let maxSliceBottomY = sliceTopY;

          preparedHalves.forEach((half, sideIdx) => {
            if (!isFirstSliceForPair && half.cursor >= half.rows.length) return;

            const boxX = sideIdx === 0 ? leftX : rightX;
            const boxRight = boxX + halfW;
            const cols = computePdfColumns(MEMBER_LIST_COLUMNS, hiddenMemberCols, boxX, halfW);

            const pillLabel = isFirstSliceForPair
              ? `${half.team.name} (${half.team.code})`
              : `${half.team.name} (${half.team.code}) (Cont.)`;

            let y = drawSectionPill(sliceTopY, pillLabel, boxX, halfW);
            const tableTopY = y;
            y = drawHalfHeader(boxX, y);

            if (half.rows.length === 0) {
              const rowH = 7.4;
              doc.setFont('times', 'italic');
              doc.setFontSize(8.2);
              doc.setTextColor(95, 95, 95);
              doc.text('No members registered.', boxX + halfW / 2, y + 4.8, { align: 'center' });
              y += rowH;
            } else {
              let drawnOnThisPage = 0;
              while (half.cursor < half.rows.length) {
                const row = half.rows[half.cursor];
                if (y + row.rowH > bottomLimitY && drawnOnThisPage > 0) break;

                if (drawnOnThisPage > 0) {
                  setDashed();
                  doc.line(boxX, y, boxRight, y);
                }

                setDashed();
                cols.forEach((col, cIdx) => {
                  if (cIdx > 0) doc.line(col.x, y, col.x, y + row.rowH);
                });
                doc.setLineDashPattern([], 0);

                doc.setFont('times', 'normal');
                doc.setFontSize(8.3);
                doc.setTextColor(...textRGB);
                const vMid = y + row.rowH / 2 + 1.0;

                cols.forEach((col) => {
                  if (col.key === 'no') {
                    doc.text(row.num, col.x + col.width / 2, vMid, { align: 'center' });
                  } else if (col.key === 'chest') {
                    doc.text(row.chest, col.x + col.width / 2, vMid, { align: 'center' });
                  } else if (col.key === 'name') {
                    const nameStartY = y + (row.rowH - row.nameLines.length * 3.6) / 2 + 2.7;
                    row.nameLines.forEach((ln, i) => {
                      doc.text(ln, col.x + 1.8, nameStartY + i * 3.6);
                    });
                  }
                });

                y += row.rowH;
                half.cursor += 1;
                drawnOnThisPage += 1;
              }
            }

            setSolid(0.5);
            doc.rect(boxX, tableTopY, halfW, y - tableTopY, 'S');
            if (y > maxSliceBottomY) maxSliceBottomY = y;
          });

          // Subtle vertical center divider between the two vertical halves when 2 teams share the page
          if (pair.length === 2 && maxSliceBottomY > sliceTopY + 10) {
            doc.setDrawColor(200, 200, 200);
            doc.setLineWidth(0.2);
            doc.setLineDashPattern([1.5, 1.5], 0);
            doc.line(centerLineX, sliceTopY, centerLineX, maxSliceBottomY);
            doc.setLineDashPattern([], 0);
          }

          lastBottomY = maxSliceBottomY;
          isFirstSliceForPair = false;
        }
      });

      drawSignaturesIfEnabled(lastBottomY, ['TEAM CAPTAIN / LEADER', 'ROSTER VERIFIER', 'FESTIVAL DIRECTOR']);

      const safeSlug = (festHeading.trim() || 'festival')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      doc.save(`${safeSlug}-candidates-list.pdf`);
      notify('Downloaded Candidates List A4 PDF (2 teams per page)!', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'PDF export failed.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  // --- Vector PDF Export: Per-Program Contestants List (with Team Name & Category) ---
  const handleDownloadProgramContestantsPdf = async () => {
    if (programContestantGroups.length === 0) {
      notify('No program contestant lists match the selected filters.', 'warning');
      return;
    }
    setIsExporting(true);
    try {
      const ctx = createReferencePdfContext('PROGRAMME CONTESTANTS LIST', 12);
      const {
        doc,
        marginX,
        contentW,
        bottomLimitY,
        primaryRGB,
        textRGB,
        setSolid,
        setDashed,
        drawTopMasthead,
        drawSectionPill,
        drawSignaturesIfEnabled,
      } = ctx;

      const xRight = marginX + contentW;
      const cols = computePdfColumns(
        CONTESTANT_LIST_COLUMNS,
        effectiveHiddenContestantCols,
        marginX,
        contentW
      );
      const nameCol = cols.find((c) => c.key === 'name');
      const teamCol = cols.find((c) => c.key === 'team');
      const catCol = cols.find((c) => c.key === 'category');

      const drawHeader = (startY: number): number => {
        const headerH = 8.0;
        doc.setFillColor(...primaryRGB);
        doc.rect(marginX, startY, contentW, headerH, 'F');
        setSolid(0.5);
        doc.rect(marginX, startY, contentW, headerH, 'S');

        doc.setFont('times', 'bold');
        doc.setFontSize(8.4);
        doc.setTextColor(255, 255, 255);
        cols.forEach((col) => {
          doc.text(col.label, col.x + col.width / 2, startY + 5.2, { align: 'center' });
        });
        return startY + headerH;
      };

      const drawProgramMetaLine = (startY: number, group: (typeof programContestantGroups)[number]): number => {
        const metaParts = [
          `Code: ${group.code}`,
          `Category: ${group.sectionLabel} (Area ${group.program.category})`,
          `Format: ${group.program.itemType}`,
          `Entries: ${group.entries.length} (${group.totalIndividuals} ${group.totalIndividuals === 1 ? 'Candidate' : 'Candidates'})`,
        ];
        doc.setFont('times', 'italic');
        doc.setFontSize(8.2);
        doc.setTextColor(70, 70, 70);
        doc.text(metaParts.join('   ·   '), marginX + contentW / 2, startY + 1, { align: 'center' });
        return startY + 4.5;
      };

      let y = 0;

      for (let gIdx = 0; gIdx < programContestantGroups.length; gIdx += 1) {
        const group = programContestantGroups[gIdx];
        if (separatePagesByProgram) {
          if (gIdx > 0) doc.addPage();
          y = await drawTopMasthead();
        } else if (gIdx === 0) {
          y = await drawTopMasthead();
        } else {
          y += 10;
          if (y + 38 > bottomLimitY) {
            doc.addPage();
            y = 16;
          }
        }

        const pillLabel = `${group.program.name.toUpperCase()}`;
        y = drawSectionPill(y, pillLabel);
        y = drawProgramMetaLine(y, group);
        let tableTopY = y;
        y = drawHeader(y);

        const closeFrame = (bottomY: number) => {
          setSolid(0.5);
          doc.rect(marginX, tableTopY, contentW, bottomY - tableTopY, 'S');
        };

        if (group.entries.length === 0) {
          const rowH = 8.4;
          doc.setFont('times', 'italic');
          doc.setFontSize(8.5);
          doc.setTextColor(95, 95, 95);
          doc.text('No contestants registered yet for this programme.', marginX + contentW / 2, y + 5.4, {
            align: 'center',
          });
          y += rowH;
        } else {
          group.entries.forEach((entry, idx) => {
            doc.setFont('times', 'normal');
            doc.setFontSize(8.4);
            const chestLines = entry.reg.chestNumbers.map((c) => c.toUpperCase());
            const nameLines = nameCol
              ? entry.reg.candidateNames.flatMap(
                  (n) => doc.splitTextToSize(n.toUpperCase(), Math.max(10, nameCol.width - 3.6)) as string[]
                )
              : [];
            const teamLines = teamCol
              ? (doc.splitTextToSize(
                  `${entry.teamName.toUpperCase()} (${entry.teamCode})`,
                  Math.max(10, teamCol.width - 3.2)
                ) as string[])
              : [];
            const catLines = catCol
              ? (doc.splitTextToSize(entry.categoryLabel.toUpperCase(), Math.max(10, catCol.width - 2.8)) as string[])
              : [];
            const hasChest = cols.some((c) => c.key === 'chest');
            const maxLines = Math.max(
              hasChest ? chestLines.length : 0,
              nameLines.length,
              teamLines.length,
              catLines.length,
              1
            );
            const rowH = Math.max(7.8, maxLines * 3.7 + 3.0);

            if (y + rowH > bottomLimitY) {
              closeFrame(y);
              doc.addPage();
              y = drawSectionPill(16, `${group.program.name.toUpperCase()} (Continued)`);
              y = drawProgramMetaLine(y, group);
              tableTopY = y;
              y = drawHeader(y);
            }

            if (idx > 0) {
              setDashed();
              doc.line(marginX, y, xRight, y);
            }

            setDashed();
            cols.forEach((col, cIdx) => {
              if (cIdx > 0) doc.line(col.x, y, col.x, y + rowH);
            });
            doc.setLineDashPattern([], 0);

            doc.setTextColor(...textRGB);
            const vMid = y + rowH / 2 + 1.0;

            cols.forEach((col) => {
              switch (col.key) {
                case 'no':
                  doc.setFont('times', 'normal');
                  doc.setFontSize(8.4);
                  doc.text(String(idx + 1).padStart(2, '0'), col.x + col.width / 2, vMid, { align: 'center' });
                  break;
                case 'chest': {
                  doc.setFont('times', 'normal');
                  doc.setFontSize(8.4);
                  const chestStartY = y + (rowH - chestLines.length * 3.7) / 2 + 2.7;
                  chestLines.forEach((ln, i) => {
                    doc.text(ln, col.x + col.width / 2, chestStartY + i * 3.7, { align: 'center' });
                  });
                  break;
                }
                case 'name': {
                  doc.setFont('times', 'normal');
                  doc.setFontSize(8.4);
                  const nameStartY = y + (rowH - nameLines.length * 3.7) / 2 + 2.7;
                  nameLines.forEach((ln, i) => {
                    doc.text(ln, col.x + 1.8, nameStartY + i * 3.7);
                  });
                  break;
                }
                case 'team': {
                  const teamStartY = y + (rowH - teamLines.length * 3.6) / 2 + 2.6;
                  doc.setFont('times', 'bold');
                  doc.setFontSize(7.8);
                  teamLines.forEach((ln, i) => {
                    doc.text(ln, col.x + col.width / 2, teamStartY + i * 3.6, { align: 'center' });
                  });
                  break;
                }
                case 'category': {
                  const catStartY = y + (rowH - catLines.length * 3.6) / 2 + 2.6;
                  doc.setFont('times', 'normal');
                  doc.setFontSize(7.6);
                  catLines.forEach((ln, i) => {
                    doc.text(ln, col.x + col.width / 2, catStartY + i * 3.6, { align: 'center' });
                  });
                  break;
                }
                case 'remarks':
                  break;
              }
            });

            y += rowH;
          });
        }

        closeFrame(y);
      }

      drawSignaturesIfEnabled(y, ['STAGE MANAGER', 'CHIEF JUDGE', 'PROGRAMME CONVENER']);

      const fileSlug =
        selectedContestantProgramId !== 'ALL' && programContestantGroups[0]
          ? programContestantGroups[0].program.name
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, '')
          : 'all-programmes';
      doc.save(`${fileSlug}-contestants-list.pdf`);
      notify('Downloaded Programme Contestants PDF!', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'PDF export failed.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const itemCount = isPrograms
    ? filteredPrograms.length
    : isProgramContestants
      ? programContestantGroups.length
      : totalPrintedMembers;
  const accentText = isCrimson ? 'text-[#B00000]' : 'text-black';
  const accentBorder = isCrimson ? 'border-[#B00000]' : 'border-black';
  const dashedBorder = isCrimson ? 'border-[#C84B4B]' : 'border-neutral-600';
  const headerBg = isCrimson ? 'bg-[#B00000]' : 'bg-black';

  return (
    <div className="space-y-6">
      {/* Print Controls Toolbar (Hidden on Print) */}
      <div className={`no-print ${CARD_CLS} p-5 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              {isPrograms
                ? 'Print & Export Program List (A4 Portrait)'
                : isProgramContestants
                  ? 'Print Each Programme’s Contestants List (A4 Portrait)'
                  : 'Print & Export Candidates List (2 Teams / Page)'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isPrograms
                ? 'Category-separated A4 Portrait PDF: Junior Category, Senior Category, and General Category — each on its own separate page.'
                : isProgramContestants
                  ? 'Shows every registered contestant per programme with Chest No., Candidate Name, Team Name, and Category / Section.'
                  : 'Displays No., Chest No., and Candidate Name with 2 teams side-by-side vertically half-by-half per A4 page.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isExporting || itemCount === 0}
              onClick={
                isPrograms
                  ? handleDownloadProgramsPdf
                  : isProgramContestants
                    ? handleDownloadProgramContestantsPdf
                    : handleDownloadMembersPdf
              }
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-40 ${
                isCrimson ? 'bg-[#B00000] hover:bg-[#8E0000]' : 'bg-slate-900 hover:bg-black'
              }`}
            >
              <Download className="h-4 w-4" />
              <span>
                {isExporting
                  ? 'Generating PDF...'
                  : isPrograms
                    ? 'Download Program_list.pdf'
                    : isProgramContestants
                      ? 'Download Contestants PDF'
                      : 'Download Candidates PDF'}
              </span>
            </button>
            <button
              type="button"
              disabled={itemCount === 0}
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-900 bg-white px-4 py-2.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-40"
            >
              <Printer className="h-4 w-4" />
              <span>Print A4 Portrait</span>
            </button>
          </div>
        </div>

        {/* Masthead Inputs */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">H1 — Fest Name (Anek Malayalam)</label>
            <input
              type="text"
              maxLength={120}
              value={festHeading}
              onChange={(e) => setFestHeading(e.target.value)}
              className={`w-full ${INPUT_CLS}`}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">H2 — Motto (Anek Malayalam)</label>
            <input
              type="text"
              maxLength={180}
              value={festMotto}
              onChange={(e) => setFestMotto(e.target.value)}
              className={`w-full ${INPUT_CLS}`}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Document Label (Anek Malayalam)</label>
            <input
              type="text"
              maxLength={80}
              value={docLabel}
              onChange={(e) => setDocLabel(e.target.value)}
              className={`w-full ${INPUT_CLS}`}
            />
          </div>
        </div>

        {/* Mode-specific Filters */}
        {isPrograms ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Section / Category Filter</label>
                <select
                  value={progSection}
                  onChange={(e) => setProgSection(e.target.value)}
                  className={`w-full ${INPUT_CLS}`}
                >
                  <option value="ALL">All Categories (Junior → Senior → General)</option>
                  {orderedProgramSections.map((sec) => (
                    <option key={sec} value={sec}>
                      {formatSectionCategoryLabel(sec)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Discipline Filter</label>
                <select
                  value={progCategory}
                  onChange={(e) => setProgCategory(e.target.value)}
                  className={`w-full ${INPUT_CLS}`}
                >
                  <option value="ALL">All Disciplines ({programs.length})</option>
                  {settings.categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Format Filter</label>
                <select
                  value={progType}
                  onChange={(e) => setProgType(e.target.value as 'ALL' | ItemType)}
                  className={`w-full ${INPUT_CLS}`}
                >
                  <option value="ALL">All Formats</option>
                  <option value="Individual">Individual Only</option>
                  <option value="Group">Group Only</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={separatePagesBySection}
                  onChange={(e) => setSeparatePagesBySection(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                />
                <span>Separate A4 Page per Category (Junior / Senior / General)</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={groupProgramsByCategory}
                  onChange={(e) => setGroupProgramsByCategory(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                />
                <span>Sub-group by Discipline</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeProgramRules}
                  onChange={(e) => setIncludeProgramRules(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                />
                <span>Show Quota</span>
              </label>
            </div>

            <PdfColumnSelector
              label="Programme List Columns (click × to delete)"
              columns={PROGRAM_LIST_COLUMNS}
              hiddenKeys={effectiveHiddenProgCols}
              onToggle={handleToggleProgCol}
              onReset={() => {
                setHiddenProgCols([]);
                setIncludeProgramRules(true);
              }}
            />
          </div>
        ) : isProgramContestants ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Programme</label>
                <select
                  value={selectedContestantProgramId}
                  onChange={(e) => setSelectedContestantProgramId(e.target.value)}
                  className={`w-full ${INPUT_CLS}`}
                >
                  <option value="ALL">All Programmes ({sortedAllPrograms.length})</option>
                  {sortedAllPrograms.map((p) => {
                    const count = registrations.filter((r) => r.programId === p.id).length;
                    return (
                      <option key={p.id} value={p.id}>
                        {p.name} — {p.section || 'General'} · {p.category} ({count})
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Category / Section</label>
                <select
                  value={contestantSection}
                  onChange={(e) => setContestantSection(e.target.value)}
                  className={`w-full ${INPUT_CLS}`}
                >
                  <option value="ALL">All Categories</option>
                  {orderedProgramSections.map((sec) => (
                    <option key={sec} value={sec}>
                      {formatSectionCategoryLabel(sec)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Team Filter</label>
                <select
                  value={contestantTeamId}
                  onChange={(e) => setContestantTeamId(e.target.value)}
                  className={`w-full ${INPUT_CLS}`}
                >
                  <option value="ALL">All Teams ({teams.length})</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Sort By</label>
                <select
                  value={contestantSort}
                  onChange={(e) => setContestantSort(e.target.value as 'team' | 'chest' | 'name')}
                  className={`w-full ${INPUT_CLS}`}
                >
                  <option value="team">Team Name</option>
                  <option value="chest">Chest Number</option>
                  <option value="name">Candidate Name</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1">
              <select
                value={contestantCategory}
                onChange={(e) => setContestantCategory(e.target.value)}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-cyan-600 focus:outline-none"
              >
                <option value="ALL">All Areas / Disciplines</option>
                {settings.categories.map((c) => (
                  <option key={c} value={c}>
                    Area {c}
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={separatePagesByProgram}
                  onChange={(e) => setSeparatePagesByProgram(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                />
                <span>Separate A4 Page per Programme</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeEmptyPrograms}
                  onChange={(e) => setIncludeEmptyPrograms(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                />
                <span>Include empty programmes</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeRemarksCol}
                  onChange={(e) => setIncludeRemarksCol(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                />
                <span>Show Sign / Remarks column</span>
              </label>
              <span className="ml-auto text-xs font-mono-num text-slate-500">
                {programContestantGroups.length} {programContestantGroups.length === 1 ? 'programme' : 'programmes'} · {totalContestantEntries} {totalContestantEntries === 1 ? 'entry' : 'entries'}
              </span>
            </div>

            <PdfColumnSelector
              label="Contestants List Columns (click × to delete)"
              columns={CONTESTANT_LIST_COLUMNS}
              hiddenKeys={effectiveHiddenContestantCols}
              onToggle={handleToggleContestantCol}
              onReset={() => {
                setHiddenContestantCols([]);
                setIncludeRemarksCol(true);
              }}
            />
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Team / House Filter</label>
                <select
                  value={selectedTeamId}
                  onChange={(e) => setSelectedTeamId(e.target.value)}
                  className={`w-full ${INPUT_CLS}`}
                >
                  <option value="ALL">All Teams ({teams.length})</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Section Filter</label>
                <select
                  value={selectedSection}
                  onChange={(e) => setSelectedSection(e.target.value)}
                  className={`w-full ${INPUT_CLS}`}
                >
                  <option value="ALL">All Sections</option>
                  {settings.sections.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Sort Members By</label>
                <select
                  value={memberSort}
                  onChange={(e) => setMemberSort(e.target.value as 'chest' | 'name')}
                  className={`w-full ${INPUT_CLS}`}
                >
                  <option value="chest">Chest Number</option>
                  <option value="name">Alphabetical Name</option>
                </select>
              </div>
            </div>

            <PdfColumnSelector
              label="Candidates List Columns (click × to delete)"
              columns={MEMBER_LIST_COLUMNS}
              hiddenKeys={hiddenMemberCols}
              onToggle={handleToggleMemberCol}
              onReset={() => setHiddenMemberCols([])}
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setPdfTheme('crimson')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                pdfTheme === 'crimson' ? 'bg-[#B00000] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Crimson Classic (Reference)
            </button>
            <button
              type="button"
              onClick={() => setPdfTheme('bw')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                pdfTheme === 'bw' ? 'bg-black text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Black &amp; White (Ink-Saver)
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includeSignatures}
              onChange={(e) => setIncludeSignatures(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-slate-900"
            />
            <span>Include official signature lines</span>
          </label>
        </div>
      </div>

      {/* LIVE A4 PORTRAIT PREVIEW & PRINT SHEET(S) */}
      {isPrograms && separatePagesBySection && itemCount > 0 ? (
        <div className="flex flex-col items-center gap-8 print:block print:gap-0">
          {sectionProgramGroups.map((secGroup, secIdx) => {
            let seq = 0;
            const isLastSheet = secIdx === sectionProgramGroups.length - 1;
            return (
              <article
                key={secGroup.section}
                aria-label={`A4 Portrait Programme List — ${secGroup.label}`}
                className={`print-only-sheet ${isCrimson ? 'print-preserve-color ' : ''}${
                  secIdx > 0 ? 'print-page-break ' : ''
                }relative w-full max-w-[794px] bg-white shadow-xl border border-slate-300 px-5 py-8 sm:px-8 sm:py-10 print:shadow-none print:border-0 print:px-3 print:py-4 font-serif`}
              >
                <span className="no-print absolute top-3 right-4 font-sans text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Page {secIdx + 1} of {sectionProgramGroups.length} · {secGroup.label}
                </span>

                <div className="space-y-7">
                  {/* Centered Anek Malayalam Masthead on each Category Page */}
                  <header className="text-center space-y-1">
                    <h1 className={`font-anek-malayalam text-4xl sm:text-5xl font-extrabold uppercase tracking-wide leading-tight ${accentText}`}>
                      {festHeading.trim() || settings.festName}
                    </h1>
                    {(festMotto.trim() || settings.tagline) && (
                      <h2 className={`font-anek-malayalam text-xs sm:text-sm font-semibold uppercase tracking-widest leading-snug max-w-2xl mx-auto ${accentText}`}>
                        {festMotto.trim() || settings.tagline}
                      </h2>
                    )}
                    {docLabel.trim() && (
                      <p className={`font-anek-malayalam text-lg sm:text-xl font-bold uppercase tracking-wide leading-snug pt-1 ${accentText}`}>
                        {docLabel.trim()}
                      </p>
                    )}
                  </header>

                  <div className="space-y-6">
                    {secGroup.subGroups.map(([subLabel, items]) => {
                      const pillTitle = subLabel
                        ? `${secGroup.label} · ${subLabel} — ${items.length} ${items.length === 1 ? 'Programme' : 'Programmes'}`
                        : `${secGroup.label} — ${items.length} ${items.length === 1 ? 'Programme' : 'Programmes'}`;
                      return (
                        <section key={`${secGroup.section}-${subLabel || 'all'}`} className="space-y-4">
                          <div className="flex justify-center">
                            <span
                              className={`inline-block rounded-full border ${accentBorder} px-7 py-1 text-sm sm:text-base font-medium ${accentText}`}
                            >
                              {pillTitle}
                            </span>
                          </div>

                          <div className="overflow-x-auto">
                            <table
                              className={`w-full border-collapse border-2 ${accentBorder} text-xs sm:text-[13px] text-neutral-900`}
                            >
                              <thead>
                                <tr className={`${headerBg} text-white font-bold`}>
                                  {previewProgCols.map((col) => (
                                    <th
                                      key={col.key}
                                      style={{ width: `${col.percent}%` }}
                                      className={`py-2.5 ${col.key === 'name' ? 'px-3' : col.key === 'quota' ? 'px-2.5' : 'px-2'} text-center`}
                                    >
                                      {col.label}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {items.map((prog, idx) => {
                                  seq += 1;
                                  const secPrefix = ((prog.section || 'General').replace(/[^a-zA-Z]/g, '').toUpperCase()[0] || 'G');
                                  const catPrefix = ((prog.category || 'P').replace(/[^a-zA-Z]/g, '').toUpperCase()[0] || 'P');
                                  const progCode = `${secPrefix}${catPrefix}${String(seq).padStart(2, '0')}`;
                                  const isLast = idx === items.length - 1;
                                  const rowBorderB = isLast ? '' : `border-b border-dashed ${dashedBorder}`;

                                  return (
                                    <tr key={prog.id} className="print-break-inside-avoid bg-white">
                                      {previewProgCols.map((col, cIdx) => {
                                        const rightBorder =
                                          cIdx < previewProgCols.length - 1
                                            ? `border-r border-dashed ${dashedBorder}`
                                            : '';
                                        switch (col.key) {
                                          case 'no':
                                            return (
                                              <td
                                                key={col.key}
                                                className={`py-2 px-2 text-center align-middle whitespace-nowrap ${rightBorder} ${rowBorderB}`}
                                              >
                                                {String(seq).padStart(2, '0')}
                                              </td>
                                            );
                                          case 'code':
                                            return (
                                              <td
                                                key={col.key}
                                                className={`py-2 px-2 text-center align-middle whitespace-nowrap ${rightBorder} ${rowBorderB}`}
                                              >
                                                {progCode}
                                              </td>
                                            );
                                          case 'name':
                                            return (
                                              <td
                                                key={col.key}
                                                className={`py-2 px-3 text-left align-middle uppercase ${rightBorder} ${rowBorderB}`}
                                              >
                                                {prog.name}
                                              </td>
                                            );
                                          case 'format':
                                            return (
                                              <td
                                                key={col.key}
                                                className={`py-2 px-2 text-center align-middle uppercase ${rightBorder} ${rowBorderB}`}
                                              >
                                                <div className="font-semibold text-[11.5px]">{prog.itemType}</div>
                                                <div className="text-[10.5px] text-neutral-600">{prog.category}</div>
                                              </td>
                                            );
                                          case 'quota':
                                            return (
                                              <td
                                                key={col.key}
                                                className={`py-2 px-2.5 align-middle uppercase ${
                                                  isGeneralSection(prog.section)
                                                    ? 'text-left text-[11px]'
                                                    : 'text-center text-xs font-medium'
                                                } ${rightBorder} ${rowBorderB}`}
                                              >
                                                {formatProgramQuotaText(prog)}
                                              </td>
                                            );
                                        }
                                      })}
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </section>
                      );
                    })}
                  </div>

                  {/* Optional Signature Block on Final Page */}
                  {includeSignatures && isLastSheet && (
                    <div className="print-break-inside-avoid pt-10 grid grid-cols-3 gap-6 text-center">
                      {['Programme Convener', 'Festival Director', 'Principal / Chair'].map((roleTitle) => (
                        <div key={roleTitle} className="space-y-1.5">
                          <div className={`h-6 border-b ${accentBorder}`} />
                          <p className={`text-[10px] font-bold uppercase tracking-[0.12em] ${accentText}`}>{roleTitle}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : isProgramContestants && separatePagesByProgram && itemCount > 0 ? (
        <div className="flex flex-col items-center gap-8 print:block print:gap-0">
          {programContestantGroups.map((group, gIdx) => {
            const isLastSheet = gIdx === programContestantGroups.length - 1;
            return (
              <article
                key={group.program.id}
                aria-label={`A4 Portrait Contestants List — ${group.program.name}`}
                className={`print-only-sheet ${isCrimson ? 'print-preserve-color ' : ''}${
                  gIdx > 0 ? 'print-page-break ' : ''
                }relative w-full max-w-[794px] bg-white shadow-xl border border-slate-300 px-5 py-8 sm:px-8 sm:py-10 print:shadow-none print:border-0 print:px-3 print:py-4 font-serif`}
              >
                <span className="no-print absolute top-3 right-4 font-sans text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Page {gIdx + 1} of {programContestantGroups.length} · {group.code}
                </span>

                <div className="space-y-6">
                  <header className="text-center space-y-1">
                    <h1 className={`font-anek-malayalam text-4xl sm:text-5xl font-extrabold uppercase tracking-wide leading-tight ${accentText}`}>
                      {festHeading.trim() || settings.festName}
                    </h1>
                    {(festMotto.trim() || settings.tagline) && (
                      <h2 className={`font-anek-malayalam text-xs sm:text-sm font-semibold uppercase tracking-widest leading-snug max-w-2xl mx-auto ${accentText}`}>
                        {festMotto.trim() || settings.tagline}
                      </h2>
                    )}
                    {docLabel.trim() && (
                      <p className={`font-anek-malayalam text-lg sm:text-xl font-bold uppercase tracking-wide leading-snug pt-1 ${accentText}`}>
                        {docLabel.trim()}
                      </p>
                    )}
                  </header>

                  <section className="space-y-3">
                    <div className="flex flex-col items-center gap-1.5">
                      <span
                        className={`inline-block rounded-full border ${accentBorder} px-7 py-1 text-sm sm:text-base font-semibold uppercase text-center ${accentText}`}
                      >
                        {group.program.name}
                      </span>
                      <p className="text-[11.5px] italic text-neutral-700 text-center">
                        Code: <span className="font-semibold not-italic">{group.code}</span> · Category:{' '}
                        <span className="font-semibold not-italic">{group.sectionLabel} (Area {group.program.category})</span> · Format:{' '}
                        <span className="font-semibold not-italic">{group.program.itemType}</span> · Entries:{' '}
                        <span className="font-semibold not-italic">
                          {group.entries.length} ({group.totalIndividuals} {group.totalIndividuals === 1 ? 'Candidate' : 'Candidates'})
                        </span>
                      </p>
                    </div>

                    <div className="overflow-x-auto">
                      <table
                        className={`w-full border-collapse border-2 ${accentBorder} text-xs text-neutral-900`}
                      >
                        <thead>
                          <tr className={`${headerBg} text-white font-bold`}>
                            {previewContestantCols.map((col) => (
                              <th
                                key={col.key}
                                style={{ width: `${col.percent}%` }}
                                className={`py-2.5 ${col.key === 'name' ? 'px-2.5' : 'px-2'} text-center`}
                              >
                                {col.label}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {group.entries.length === 0 ? (
                            <tr>
                              <td
                                colSpan={previewContestantCols.length}
                                className="px-3 py-6 text-center italic text-neutral-600"
                              >
                                No contestants registered yet for this programme.
                              </td>
                            </tr>
                          ) : (
                            group.entries.map((entry, idx) => {
                              const isLast = idx === group.entries.length - 1;
                              const rowBorderB = isLast ? '' : `border-b border-dashed ${dashedBorder}`;
                              return (
                                <tr key={entry.reg.id} className="print-break-inside-avoid bg-white">
                                  {previewContestantCols.map((col, cIdx) => {
                                    const rightBorder =
                                      cIdx < previewContestantCols.length - 1
                                        ? `border-r border-dashed ${dashedBorder}`
                                        : '';
                                    switch (col.key) {
                                      case 'no':
                                        return (
                                          <td
                                            key={col.key}
                                            className={`py-2 px-2 text-center align-middle whitespace-nowrap ${rightBorder} ${rowBorderB}`}
                                          >
                                            {String(idx + 1).padStart(2, '0')}
                                          </td>
                                        );
                                      case 'chest':
                                        return (
                                          <td
                                            key={col.key}
                                            className={`py-2 px-2 text-center align-middle uppercase ${rightBorder} ${rowBorderB}`}
                                          >
                                            {entry.reg.chestNumbers.map((ch, i) => (
                                              <div key={`${entry.reg.id}-ch-${i}`} className="font-mono text-[11px] leading-snug">
                                                {ch}
                                              </div>
                                            ))}
                                          </td>
                                        );
                                      case 'name':
                                        return (
                                          <td
                                            key={col.key}
                                            className={`py-2 px-2.5 text-left align-middle uppercase ${rightBorder} ${rowBorderB}`}
                                          >
                                            {entry.reg.candidateNames.map((nm, i) => (
                                              <div key={`${entry.reg.id}-nm-${i}`} className="leading-snug">
                                                {nm}
                                              </div>
                                            ))}
                                          </td>
                                        );
                                      case 'team':
                                        return (
                                          <td
                                            key={col.key}
                                            className={`py-2 px-2 text-center align-middle uppercase font-semibold text-[11px] ${rightBorder} ${rowBorderB}`}
                                          >
                                            {entry.teamName}
                                            <span className="block font-normal text-[10px] text-neutral-600">
                                              ({entry.teamCode})
                                            </span>
                                          </td>
                                        );
                                      case 'category':
                                        return (
                                          <td
                                            key={col.key}
                                            className={`py-2 px-2 text-center align-middle uppercase text-[11px] ${rightBorder} ${rowBorderB}`}
                                          >
                                            {entry.categoryLabel}
                                          </td>
                                        );
                                      case 'remarks':
                                        return (
                                          <td
                                            key={col.key}
                                            className={`py-2 px-2 ${rightBorder} ${rowBorderB}`}
                                          />
                                        );
                                    }
                                  })}
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  {includeSignatures && isLastSheet && (
                    <div className="print-break-inside-avoid pt-10 grid grid-cols-3 gap-6 text-center">
                      {['Stage Manager', 'Chief Judge', 'Programme Convener'].map((roleTitle) => (
                        <div key={roleTitle} className="space-y-1.5">
                          <div className={`h-6 border-b ${accentBorder}`} />
                          <p className={`text-[10px] font-bold uppercase tracking-[0.12em] ${accentText}`}>{roleTitle}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="flex justify-center">
          <article
            aria-label={isPrograms ? 'A4 Portrait Programme List' : 'A4 Portrait Candidates List (2 Teams Per Page)'}
            className={`print-only-sheet ${isCrimson ? 'print-preserve-color ' : ''}w-full max-w-[794px] bg-white shadow-xl border border-slate-300 px-5 py-8 sm:px-8 sm:py-10 print:shadow-none print:border-0 print:px-3 print:py-4 font-serif`}
          >
            {itemCount === 0 ? (
              <div className="border border-dashed border-slate-400 py-14 text-center">
                <FileText className="mx-auto h-7 w-7 text-slate-500" />
                <p className="mt-2 text-sm font-bold uppercase tracking-wider text-slate-700">
                  No Records Match Active Filters
                </p>
              </div>
            ) : (
              <div className="space-y-8">
                {/* Centered Anek Malayalam Masthead (Shown ONCE at Top of Page) */}
                <header className="text-center space-y-1">
                  <h1 className={`font-anek-malayalam text-4xl sm:text-5xl font-extrabold uppercase tracking-wide leading-tight ${accentText}`}>
                    {festHeading.trim() || settings.festName}
                  </h1>
                  {(festMotto.trim() || settings.tagline) && (
                    <h2 className={`font-anek-malayalam text-xs sm:text-sm font-semibold uppercase tracking-widest leading-snug max-w-2xl mx-auto ${accentText}`}>
                      {festMotto.trim() || settings.tagline}
                    </h2>
                  )}
                  {docLabel.trim() && (
                    <p className={`font-anek-malayalam text-lg sm:text-xl font-bold uppercase tracking-wide leading-snug pt-1 ${accentText}`}>
                      {docLabel.trim()}
                    </p>
                  )}
                </header>

                {/* BODY: CONTINUOUS PROGRAMS LIST OR 2-TEAMS-PER-PAGE CANDIDATES ROSTER */}
                {isPrograms ? (
                  <div className="space-y-8">
                    {sectionProgramGroups.map((secGroup) => {
                      let seq = 0;
                      return (
                        <div key={secGroup.section} className="space-y-6">
                          {secGroup.subGroups.map(([subLabel, items]) => {
                            const pillTitle = subLabel
                              ? `${secGroup.label} · ${subLabel} — ${items.length} ${items.length === 1 ? 'Programme' : 'Programmes'}`
                              : `${secGroup.label} — ${items.length} ${items.length === 1 ? 'Programme' : 'Programmes'}`;
                            return (
                              <section key={`${secGroup.section}-${subLabel || 'all'}`} className="space-y-4">
                                <div className="flex justify-center">
                                  <span
                                    className={`inline-block rounded-full border ${accentBorder} px-7 py-1 text-sm sm:text-base font-medium ${accentText}`}
                                  >
                                    {pillTitle}
                                  </span>
                                </div>

                                <div className="overflow-x-auto">
                                  <table
                                    className={`w-full border-collapse border-2 ${accentBorder} text-xs sm:text-[13px] text-neutral-900`}
                                  >
                                    <thead>
                                      <tr className={`${headerBg} text-white font-bold`}>
                                        {previewProgCols.map((col) => (
                                          <th
                                            key={col.key}
                                            style={{ width: `${col.percent}%` }}
                                            className={`py-2.5 ${col.key === 'name' ? 'px-3' : col.key === 'quota' ? 'px-2.5' : 'px-2'} text-center`}
                                          >
                                            {col.label}
                                          </th>
                                        ))}
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {items.map((prog, idx) => {
                                        seq += 1;
                                        const secPrefix = ((prog.section || 'General').replace(/[^a-zA-Z]/g, '').toUpperCase()[0] || 'G');
                                        const catPrefix = ((prog.category || 'P').replace(/[^a-zA-Z]/g, '').toUpperCase()[0] || 'P');
                                        const progCode = `${secPrefix}${catPrefix}${String(seq).padStart(2, '0')}`;
                                        const isLast = idx === items.length - 1;
                                        const rowBorderB = isLast ? '' : `border-b border-dashed ${dashedBorder}`;

                                        return (
                                          <tr key={prog.id} className="print-break-inside-avoid bg-white">
                                            {previewProgCols.map((col, cIdx) => {
                                              const rightBorder =
                                                cIdx < previewProgCols.length - 1
                                                  ? `border-r border-dashed ${dashedBorder}`
                                                  : '';
                                              switch (col.key) {
                                                case 'no':
                                                  return (
                                                    <td
                                                      key={col.key}
                                                      className={`py-2 px-2 text-center align-middle whitespace-nowrap ${rightBorder} ${rowBorderB}`}
                                                    >
                                                      {String(seq).padStart(2, '0')}
                                                    </td>
                                                  );
                                                case 'code':
                                                  return (
                                                    <td
                                                      key={col.key}
                                                      className={`py-2 px-2 text-center align-middle whitespace-nowrap ${rightBorder} ${rowBorderB}`}
                                                    >
                                                      {progCode}
                                                    </td>
                                                  );
                                                case 'name':
                                                  return (
                                                    <td
                                                      key={col.key}
                                                      className={`py-2 px-3 text-left align-middle uppercase ${rightBorder} ${rowBorderB}`}
                                                    >
                                                      {prog.name}
                                                    </td>
                                                  );
                                                case 'format':
                                                  return (
                                                    <td
                                                      key={col.key}
                                                      className={`py-2 px-2 text-center align-middle uppercase ${rightBorder} ${rowBorderB}`}
                                                    >
                                                      <div className="font-semibold text-[11.5px]">{prog.itemType}</div>
                                                      <div className="text-[10.5px] text-neutral-600">{prog.category}</div>
                                                    </td>
                                                  );
                                                case 'quota':
                                                  return (
                                                    <td
                                                      key={col.key}
                                                      className={`py-2 px-2.5 align-middle uppercase ${
                                                        isGeneralSection(prog.section)
                                                          ? 'text-left text-[11px]'
                                                          : 'text-center text-xs font-medium'
                                                      } ${rightBorder} ${rowBorderB}`}
                                                    >
                                                      {formatProgramQuotaText(prog)}
                                                    </td>
                                                  );
                                              }
                                            })}
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              </section>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                ) : isProgramContestants ? (
                  <div className="space-y-8">
                    {programContestantGroups.map((group) => (
                      <section key={group.program.id} className="space-y-3 print-break-inside-avoid">
                        <div className="flex flex-col items-center gap-1">
                          <span
                            className={`inline-block rounded-full border ${accentBorder} px-6 py-0.5 text-sm font-semibold uppercase text-center ${accentText}`}
                          >
                            {group.program.name}
                          </span>
                          <p className="text-[11px] italic text-neutral-700 text-center">
                            Code: <span className="font-semibold not-italic">{group.code}</span> · Category:{' '}
                            <span className="font-semibold not-italic">{group.sectionLabel} (Area {group.program.category})</span> · Format:{' '}
                            <span className="font-semibold not-italic">{group.program.itemType}</span> · Entries:{' '}
                            <span className="font-semibold not-italic">
                              {group.entries.length} ({group.totalIndividuals} {group.totalIndividuals === 1 ? 'Candidate' : 'Candidates'})
                            </span>
                          </p>
                        </div>

                        <div className="overflow-x-auto">
                          <table className={`w-full border-collapse border-2 ${accentBorder} text-xs text-neutral-900`}>
                            <thead>
                              <tr className={`${headerBg} text-white font-bold`}>
                                {previewContestantCols.map((col) => (
                                  <th
                                    key={col.key}
                                    style={{ width: `${col.percent}%` }}
                                    className={`py-2 ${col.key === 'name' ? 'px-2.5' : 'px-2'} text-center`}
                                  >
                                    {col.label}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {group.entries.length === 0 ? (
                                <tr>
                                  <td
                                    colSpan={previewContestantCols.length}
                                    className="px-3 py-5 text-center italic text-neutral-600"
                                  >
                                    No contestants registered yet for this programme.
                                  </td>
                                </tr>
                              ) : (
                                group.entries.map((entry, idx) => {
                                  const isLast = idx === group.entries.length - 1;
                                  const rowBorderB = isLast ? '' : `border-b border-dashed ${dashedBorder}`;
                                  return (
                                    <tr key={entry.reg.id} className="print-break-inside-avoid bg-white">
                                      {previewContestantCols.map((col, cIdx) => {
                                        const rightBorder =
                                          cIdx < previewContestantCols.length - 1
                                            ? `border-r border-dashed ${dashedBorder}`
                                            : '';
                                        switch (col.key) {
                                          case 'no':
                                            return (
                                              <td
                                                key={col.key}
                                                className={`py-1.5 px-2 text-center align-middle whitespace-nowrap ${rightBorder} ${rowBorderB}`}
                                              >
                                                {String(idx + 1).padStart(2, '0')}
                                              </td>
                                            );
                                          case 'chest':
                                            return (
                                              <td
                                                key={col.key}
                                                className={`py-1.5 px-2 text-center align-middle uppercase ${rightBorder} ${rowBorderB}`}
                                              >
                                                {entry.reg.chestNumbers.map((ch, i) => (
                                                  <div key={`${entry.reg.id}-ch-${i}`} className="font-mono text-[11px] leading-snug">
                                                    {ch}
                                                  </div>
                                                ))}
                                              </td>
                                            );
                                          case 'name':
                                            return (
                                              <td
                                                key={col.key}
                                                className={`py-1.5 px-2.5 text-left align-middle uppercase ${rightBorder} ${rowBorderB}`}
                                              >
                                                {entry.reg.candidateNames.map((nm, i) => (
                                                  <div key={`${entry.reg.id}-nm-${i}`} className="leading-snug">
                                                    {nm}
                                                  </div>
                                                ))}
                                              </td>
                                            );
                                          case 'team':
                                            return (
                                              <td
                                                key={col.key}
                                                className={`py-1.5 px-2 text-center align-middle uppercase font-semibold text-[11px] ${rightBorder} ${rowBorderB}`}
                                              >
                                                {entry.teamName}
                                                <span className="block font-normal text-[10px] text-neutral-600">
                                                  ({entry.teamCode})
                                                </span>
                                              </td>
                                            );
                                          case 'category':
                                            return (
                                              <td
                                                key={col.key}
                                                className={`py-1.5 px-2 text-center align-middle uppercase text-[11px] ${rightBorder} ${rowBorderB}`}
                                              >
                                                {entry.categoryLabel}
                                              </td>
                                            );
                                          case 'remarks':
                                            return (
                                              <td
                                                key={col.key}
                                                className={`py-1.5 px-2 ${rightBorder} ${rowBorderB}`}
                                              />
                                            );
                                        }
                                      })}
                                    </tr>
                                  );
                                })
                              )}
                            </tbody>
                          </table>
                        </div>
                      </section>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-8">
                    {teamPairs.map((pair, pairIdx) => (
                      <div
                        key={`pair-${pairIdx}`}
                        className={`grid grid-cols-1 md:grid-cols-2 print:grid-cols-2 gap-5 items-start relative ${
                          pairIdx > 0 ? 'print-page-break pt-4 border-t border-dashed border-slate-300 print:border-t-0 print:pt-0' : ''
                        }`}
                      >
                        {pair.map(({ team, members }) => (
                          <section key={team.id} className="space-y-3 min-w-0">
                            {/* Centered Rounded Capsule Team Pill */}
                            <div className="flex justify-center">
                              <span
                                className={`inline-block rounded-full border ${accentBorder} px-5 py-0.5 text-xs sm:text-sm font-medium text-center ${accentText}`}
                              >
                                {team.name} ({team.code})
                              </span>
                            </div>

                            {/* Exact 3-Column Table: No. | Chest No. | Candidate Name */}
                            <div className="overflow-x-auto">
                              <table
                                className={`w-full border-collapse border-2 ${accentBorder} text-[11.5px] sm:text-xs text-neutral-900`}
                              >
                                <thead>
                                  <tr className={`${headerBg} text-white font-bold`}>
                                    {previewMemberCols.map((col) => (
                                      <th
                                        key={col.key}
                                        style={{ width: `${col.percent}%` }}
                                        className={`py-2 ${col.key === 'name' ? 'px-2' : 'px-1.5'} text-center`}
                                      >
                                        {col.label}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {members.length === 0 ? (
                                    <tr>
                                      <td
                                        colSpan={previewMemberCols.length}
                                        className="px-2 py-4 text-center italic text-neutral-600"
                                      >
                                        No members registered.
                                      </td>
                                    </tr>
                                  ) : (
                                    members.map((cand, idx) => {
                                      const isLast = idx === members.length - 1;
                                      const rowBorderB = isLast ? '' : `border-b border-dashed ${dashedBorder}`;
                                      return (
                                        <tr key={cand.id} className="print-break-inside-avoid bg-white">
                                          {previewMemberCols.map((col, cIdx) => {
                                            const rightBorder =
                                              cIdx < previewMemberCols.length - 1
                                                ? `border-r border-dashed ${dashedBorder}`
                                                : '';
                                            if (col.key === 'no') {
                                              return (
                                                <td
                                                  key={col.key}
                                                  className={`py-1.5 px-1.5 text-center align-middle whitespace-nowrap ${rightBorder} ${rowBorderB}`}
                                                >
                                                  {String(idx + 1).padStart(2, '0')}
                                                </td>
                                              );
                                            }
                                            if (col.key === 'chest') {
                                              return (
                                                <td
                                                  key={col.key}
                                                  className={`py-1.5 px-1.5 text-center align-middle whitespace-nowrap uppercase ${rightBorder} ${rowBorderB}`}
                                                >
                                                  {cand.chestNumber}
                                                </td>
                                              );
                                            }
                                            return (
                                              <td
                                                key={col.key}
                                                className={`py-1.5 px-2 text-left align-middle uppercase ${rightBorder} ${rowBorderB}`}
                                              >
                                                {cand.name}
                                              </td>
                                            );
                                          })}
                                        </tr>
                                      );
                                    })
                                  )}
                                </tbody>
                              </table>
                            </div>
                          </section>
                        ))}
                      </div>
                    ))}
                  </div>
                )}

                {/* Optional Signature Block */}
                {includeSignatures && (
                  <div className="print-break-inside-avoid pt-10 grid grid-cols-3 gap-6 text-center">
                    {(isPrograms
                      ? ['Programme Convener', 'Festival Director', 'Principal / Chair']
                      : isProgramContestants
                        ? ['Stage Manager', 'Chief Judge', 'Programme Convener']
                        : ['Team Captain / Leader', 'Roster Verifier', 'Festival Director']
                    ).map((roleTitle) => (
                      <div key={roleTitle} className="space-y-1.5">
                        <div className={`h-6 border-b ${accentBorder}`} />
                        <p className={`text-[10px] font-bold uppercase tracking-[0.12em] ${accentText}`}>{roleTitle}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </article>
        </div>
      )}
    </div>
  );
}
