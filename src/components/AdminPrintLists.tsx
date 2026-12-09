import { useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import { Download, FileText, Printer } from 'lucide-react';
import { useFestival } from '../context/FestivalContext';
import { useToast } from '../context/ToastContext';
import { drawAnekMalayalamMasthead } from '../lib/pdfMastheadFont';
import type { Candidate, ItemType, Program, Team } from '../types/festival';

const INPUT_CLS =
  'rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:outline-none';
const CARD_CLS = 'rounded-xl border border-slate-200 bg-white shadow-xs';

interface AdminPrintListsProps {
  mode: 'programs' | 'members';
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

export function AdminPrintLists({ mode }: AdminPrintListsProps) {
  const { settings, programs, teams, candidates } = useFestival();
  const { notify } = useToast();

  const isPrograms = mode === 'programs';

  // Shared print masthead controls
  const [festHeading, setFestHeading] = useState(settings.festName);
  const [festMotto, setFestMotto] = useState(settings.tagline);
  const [docLabel, setDocLabel] = useState(isPrograms ? 'PROGRAMME LIST' : 'CANDIDATES LIST');
  const [pdfTheme, setPdfTheme] = useState<'crimson' | 'bw'>(isPrograms ? 'crimson' : 'crimson');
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

      // Column widths summing to 184 mm
      const colNoW = 13;
      const colCodeW = 19;
      const colNameW = includeProgramRules ? 55 : 75;
      const colFormatW = 28;
      const colStageW = includeProgramRules ? 36 : 49;
      const colRulesW = includeProgramRules
        ? contentW - (colNoW + colCodeW + colNameW + colFormatW + colStageW)
        : 0;

      const xNo = marginX;
      const xCode = xNo + colNoW;
      const xName = xCode + colCodeW;
      const xFormat = xName + colNameW;
      const xStage = xFormat + colFormatW;
      const xRules = xStage + colStageW;

      const drawProgHeader = (startY: number): number => {
        const headerH = 8.2;
        doc.setFillColor(...primaryRGB);
        doc.rect(marginX, startY, contentW, headerH, 'F');
        setSolid(0.55);
        doc.rect(marginX, startY, contentW, headerH, 'S');

        doc.setFont('times', 'bold');
        doc.setFontSize(9.0);
        doc.setTextColor(255, 255, 255);
        doc.text('No.', xNo + colNoW / 2, startY + 5.4, { align: 'center' });
        doc.text('Code', xCode + colCodeW / 2, startY + 5.4, { align: 'center' });
        doc.text('Programme Name', xName + colNameW / 2, startY + 5.4, { align: 'center' });
        doc.text('Format / Area', xFormat + colFormatW / 2, startY + 5.4, { align: 'center' });
        doc.text('Stage & Timing', xStage + colStageW / 2, startY + 5.4, { align: 'center' });
        if (includeProgramRules) {
          doc.text('Quota', xRules + colRulesW / 2, startY + 5.4, { align: 'center' });
        }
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
            const nameLines = doc.splitTextToSize(prog.name.toUpperCase(), colNameW - 4.5) as string[];
            const formatLines = [
              prog.itemType.toUpperCase(),
              ...((doc.splitTextToSize(prog.category.toUpperCase(), colFormatW - 3.5) as string[]) || []),
            ];
            const stageText = prog.scheduleTime
              ? `${prog.stage} (${prog.scheduleTime})`
              : prog.stage || 'Main Stage';
            const stageLines = doc.splitTextToSize(stageText.toUpperCase(), colStageW - 4.5) as string[];
            const ruleText = formatProgramQuotaText(prog);
            const ruleLines = includeProgramRules
              ? (doc.splitTextToSize(ruleText, colRulesW - 4.5) as string[])
              : [];

            const maxLines = Math.max(nameLines.length, formatLines.length, stageLines.length, ruleLines.length, 1);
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
            doc.line(xCode, y, xCode, y + rowH);
            doc.line(xName, y, xName, y + rowH);
            doc.line(xFormat, y, xFormat, y + rowH);
            doc.line(xStage, y, xStage, y + rowH);
            if (includeProgramRules) {
              doc.line(xRules, y, xRules, y + rowH);
            }
            doc.setLineDashPattern([], 0);

            doc.setFont('times', 'normal');
            doc.setFontSize(8.8);
            doc.setTextColor(...textRGB);
            const vMid = y + rowH / 2 + 1.1;

            doc.text(String(sectionSeq).padStart(2, '0'), xNo + colNoW / 2, vMid, { align: 'center' });
            doc.text(progCode, xCode + colCodeW / 2, vMid, { align: 'center' });

            const nameStartY = y + (rowH - nameLines.length * 3.9) / 2 + 2.9;
            nameLines.forEach((ln, i) => doc.text(ln, xName + 2.2, nameStartY + i * 3.9));

            // Format + Discipline stacked cleanly in Format / Area column
            const fmtStartY = y + (rowH - formatLines.length * 3.5) / 2 + 2.7;
            formatLines.forEach((ln, i) => {
              doc.setFont('times', i === 0 ? 'bold' : 'normal');
              doc.setFontSize(i === 0 ? 8.1 : 7.4);
              if (i === 0) {
                doc.setTextColor(...textRGB);
              } else {
                doc.setTextColor(85, 85, 85);
              }
              doc.text(ln, xFormat + colFormatW / 2, fmtStartY + i * 3.5, { align: 'center' });
            });

            doc.setFont('times', 'normal');
            doc.setFontSize(8.6);
            doc.setTextColor(...textRGB);
            const stageStartY = y + (rowH - stageLines.length * 3.9) / 2 + 2.9;
            stageLines.forEach((ln, i) => doc.text(ln, xStage + 2.2, stageStartY + i * 3.9));

            if (includeProgramRules) {
              if (!isGeneralSection(prog.section)) {
                doc.setFont('times', 'normal');
                doc.setFontSize(9.0);
                doc.text(ruleText, xRules + colRulesW / 2, vMid, { align: 'center' });
              } else {
                doc.setFont('times', 'normal');
                doc.setFontSize(8.0);
                const ruleStartY = y + (rowH - ruleLines.length * 3.7) / 2 + 2.8;
                ruleLines.forEach((ln, i) => doc.text(ln, xRules + 2.2, ruleStartY + i * 3.7));
              }
            }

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

      // Exact 3 columns inside each 92 mm vertical half: No. | Chest No. | Candidate Name
      const colNoW = 11;
      const colChestW = 22;
      const colNameW = halfW - (colNoW + colChestW); // 59 mm

      const drawHalfHeader = (boxX: number, startY: number): number => {
        const headerH = 7.4;
        doc.setFillColor(...primaryRGB);
        doc.rect(boxX, startY, halfW, headerH, 'F');
        setSolid(0.5);
        doc.rect(boxX, startY, halfW, headerH, 'S');

        doc.setFont('times', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(255, 255, 255);
        doc.text('No.', boxX + colNoW / 2, startY + 4.9, { align: 'center' });
        doc.text('Chest No.', boxX + colNoW + colChestW / 2, startY + 4.9, { align: 'center' });
        doc.text('Candidate Name', boxX + colNoW + colChestW + colNameW / 2, startY + 4.9, { align: 'center' });
        return startY + headerH;
      };

      // Draw H1, H2, Document Label in Anek Malayalam ONCE at the very top of Page 1
      const page1StartY = await drawTopMasthead();
      let lastBottomY = page1StartY;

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
            const nameLines = doc.splitTextToSize(cand.name.toUpperCase(), colNameW - 3.5) as string[];
            const rowH = Math.max(6.8, nameLines.length * 3.6 + 2.8);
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
            // Skip drawing on continuation slice if this half already finished
            if (!isFirstSliceForPair && half.cursor >= half.rows.length) return;

            const boxX = sideIdx === 0 ? leftX : rightX;
            const boxRight = boxX + halfW;
            const xChest = boxX + colNoW;
            const xName = xChest + colChestW;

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
                doc.line(xChest, y, xChest, y + row.rowH);
                doc.line(xName, y, xName, y + row.rowH);
                doc.setLineDashPattern([], 0);

                doc.setFont('times', 'normal');
                doc.setFontSize(8.3);
                doc.setTextColor(...textRGB);
                const vMid = y + row.rowH / 2 + 1.0;

                doc.text(row.num, boxX + colNoW / 2, vMid, { align: 'center' });
                doc.text(row.chest, xChest + colChestW / 2, vMid, { align: 'center' });

                const nameStartY = y + (row.rowH - row.nameLines.length * 3.6) / 2 + 2.7;
                row.nameLines.forEach((ln, i) => {
                  doc.text(ln, xName + 1.8, nameStartY + i * 3.6);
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

  const itemCount = isPrograms ? filteredPrograms.length : totalPrintedMembers;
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
                : 'Print & Export Candidates List (2 Teams / Page)'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isPrograms
                ? 'Category-separated A4 Portrait PDF: Junior Category, Senior Category, and General Category — each on its own separate page.'
                : 'Displays No., Chest No., and Candidate Name with 2 teams side-by-side vertically half-by-half per A4 page.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isExporting || itemCount === 0}
              onClick={isPrograms ? handleDownloadProgramsPdf : handleDownloadMembersPdf}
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
          </div>
        ) : (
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
                                  <th className="py-2.5 px-2 text-center w-[7%]">No.</th>
                                  <th className="py-2.5 px-2 text-center w-[10%]">Code</th>
                                  <th className="py-2.5 px-3 text-center">Programme Name</th>
                                  <th className="py-2.5 px-2 text-center w-[16%]">Format / Area</th>
                                  <th className="py-2.5 px-3 text-center w-[21%]">Stage &amp; Timing</th>
                                  {includeProgramRules && (
                                    <th className="py-2.5 px-2.5 text-center w-[18%]">Quota</th>
                                  )}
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
                                      <td
                                        className={`py-2 px-2 text-center align-middle whitespace-nowrap border-r border-dashed ${dashedBorder} ${rowBorderB}`}
                                      >
                                        {String(seq).padStart(2, '0')}
                                      </td>
                                      <td
                                        className={`py-2 px-2 text-center align-middle whitespace-nowrap border-r border-dashed ${dashedBorder} ${rowBorderB}`}
                                      >
                                        {progCode}
                                      </td>
                                      <td
                                        className={`py-2 px-3 text-left align-middle uppercase border-r border-dashed ${dashedBorder} ${rowBorderB}`}
                                      >
                                        {prog.name}
                                      </td>
                                      <td
                                        className={`py-2 px-2 text-center align-middle uppercase border-r border-dashed ${dashedBorder} ${rowBorderB}`}
                                      >
                                        <div className="font-semibold text-[11.5px]">{prog.itemType}</div>
                                        <div className="text-[10.5px] text-neutral-600">{prog.category}</div>
                                      </td>
                                      <td
                                        className={`py-2 px-3 text-left align-middle uppercase ${
                                          includeProgramRules ? `border-r border-dashed ${dashedBorder} ` : ''
                                        }${rowBorderB}`}
                                      >
                                        <div>{prog.stage || 'MAIN STAGE'}</div>
                                        {prog.scheduleTime && (
                                          <div className="text-[11px] text-neutral-600">{prog.scheduleTime}</div>
                                        )}
                                      </td>
                                      {includeProgramRules && (
                                        <td
                                          className={`py-2 px-2.5 align-middle uppercase ${
                                            isGeneralSection(prog.section)
                                              ? 'text-left text-[11px]'
                                              : 'text-center text-xs font-medium'
                                          } ${rowBorderB}`}
                                        >
                                          {formatProgramQuotaText(prog)}
                                        </td>
                                      )}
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
                                        <th className="py-2.5 px-2 text-center w-[7%]">No.</th>
                                        <th className="py-2.5 px-2 text-center w-[10%]">Code</th>
                                        <th className="py-2.5 px-3 text-center">Programme Name</th>
                                        <th className="py-2.5 px-2 text-center w-[16%]">Format / Area</th>
                                        <th className="py-2.5 px-3 text-center w-[21%]">Stage &amp; Timing</th>
                                        {includeProgramRules && (
                                          <th className="py-2.5 px-2.5 text-center w-[18%]">Quota</th>
                                        )}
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
                                            <td
                                              className={`py-2 px-2 text-center align-middle whitespace-nowrap border-r border-dashed ${dashedBorder} ${rowBorderB}`}
                                            >
                                              {String(seq).padStart(2, '0')}
                                            </td>
                                            <td
                                              className={`py-2 px-2 text-center align-middle whitespace-nowrap border-r border-dashed ${dashedBorder} ${rowBorderB}`}
                                            >
                                              {progCode}
                                            </td>
                                            <td
                                              className={`py-2 px-3 text-left align-middle uppercase border-r border-dashed ${dashedBorder} ${rowBorderB}`}
                                            >
                                              {prog.name}
                                            </td>
                                            <td
                                              className={`py-2 px-2 text-center align-middle uppercase border-r border-dashed ${dashedBorder} ${rowBorderB}`}
                                            >
                                              <div className="font-semibold text-[11.5px]">{prog.itemType}</div>
                                              <div className="text-[10.5px] text-neutral-600">{prog.category}</div>
                                            </td>
                                            <td
                                              className={`py-2 px-3 text-left align-middle uppercase ${
                                                includeProgramRules ? `border-r border-dashed ${dashedBorder} ` : ''
                                              }${rowBorderB}`}
                                            >
                                              <div>{prog.stage || 'MAIN STAGE'}</div>
                                              {prog.scheduleTime && (
                                                <div className="text-[11px] text-neutral-600">{prog.scheduleTime}</div>
                                              )}
                                            </td>
                                            {includeProgramRules && (
                                              <td
                                                className={`py-2 px-2.5 align-middle uppercase ${
                                                  isGeneralSection(prog.section)
                                                    ? 'text-left text-[11px]'
                                                    : 'text-center text-xs font-medium'
                                                } ${rowBorderB}`}
                                              >
                                                {formatProgramQuotaText(prog)}
                                              </td>
                                            )}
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
                                    <th className="py-2 px-1.5 text-center w-[13%]">No.</th>
                                    <th className="py-2 px-1.5 text-center w-[25%]">Chest No.</th>
                                    <th className="py-2 px-2 text-center">Candidate Name</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {members.length === 0 ? (
                                    <tr>
                                      <td colSpan={3} className="px-2 py-4 text-center italic text-neutral-600">
                                        No members registered.
                                      </td>
                                    </tr>
                                  ) : (
                                    members.map((cand, idx) => {
                                      const isLast = idx === members.length - 1;
                                      const rowBorderB = isLast ? '' : `border-b border-dashed ${dashedBorder}`;
                                      return (
                                        <tr key={cand.id} className="print-break-inside-avoid bg-white">
                                          <td
                                            className={`py-1.5 px-1.5 text-center align-middle whitespace-nowrap border-r border-dashed ${dashedBorder} ${rowBorderB}`}
                                          >
                                            {String(idx + 1).padStart(2, '0')}
                                          </td>
                                          <td
                                            className={`py-1.5 px-1.5 text-center align-middle whitespace-nowrap uppercase border-r border-dashed ${dashedBorder} ${rowBorderB}`}
                                          >
                                            {cand.chestNumber}
                                          </td>
                                          <td
                                            className={`py-1.5 px-2 text-left align-middle uppercase ${rowBorderB}`}
                                          >
                                            {cand.name}
                                          </td>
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
