import { useEffect, useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import { CheckSquare, Download, Eye, EyeOff, FileText, Printer, Search, Square } from 'lucide-react';
import { useFestival } from '../context/FestivalContext';
import { useToast } from '../context/ToastContext';
import { drawAnekMalayalamMasthead } from '../lib/pdfMastheadFont';
import {
  PdfColumnSelector,
  computePdfColumns,
  toggleHiddenPdfColumn,
  type PdfColumnDef,
} from './PdfColumnSelector';
import type { ItemType, ProgramResult } from '../types/festival';

type ResultColKey = 'rank' | 'chest' | 'participant' | 'team' | 'grade' | 'points';
type GrandTotalColKey = 'rank' | 'team' | 'entries' | 'individual' | 'group' | 'total';

const RESULT_COLUMNS: readonly PdfColumnDef<ResultColKey>[] = [
  { key: 'rank', label: 'Rank', weight: 18 },
  { key: 'chest', label: 'Chest No.', weight: 26 },
  { key: 'participant', label: 'Participant(s)', weight: 64 },
  { key: 'team', label: 'Team / House', weight: 42 },
  { key: 'grade', label: 'Grade', weight: 16 },
  { key: 'points', label: 'Points', weight: 26 },
];

const RESULT_COMPACT_HEADER: Record<ResultColKey, string> = {
  rank: 'Rank',
  chest: 'Chest',
  participant: 'Participant(s)',
  team: 'Team',
  grade: 'Grd',
  points: 'Pts',
};

const GRAND_TOTAL_COLUMNS: readonly PdfColumnDef<GrandTotalColKey>[] = [
  { key: 'rank', label: 'Rank', weight: 18 },
  { key: 'team', label: 'Team / House', weight: 72 },
  { key: 'entries', label: 'Entries', weight: 22 },
  { key: 'individual', label: 'Ind. Pts', weight: 22 },
  { key: 'group', label: 'Group Pts', weight: 22 },
  { key: 'total', label: 'Total Pts', weight: 28 },
];

const INPUT_CLS =
  'rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:outline-none';

const NO_RESULT_MESSAGE = 'No Result — No participant qualified for any position or grade.';

function positionLabel(pos: number): string {
  if (pos === 1) return '1ST';
  if (pos === 2) return '2ND';
  if (pos === 3) return '3RD';
  return 'GRADE';
}

export function AdminResultsPrintSheet() {
  const {
    adminResults: results,
    teams,
    settings,
    setProgramResultPublic,
    setMultipleProgramResultsPublic,
  } = useFestival();
  const { notify } = useToast();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [catFilter, setCatFilter] = useState<string>('All');
  const [typeFilter, setTypeFilter] = useState<ItemType | 'All'>('All');
  const [visibilityFilter, setVisibilityFilter] = useState<'All' | 'Public' | 'Hidden'>('All');
  const [search, setSearch] = useState('');
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [bulkToggling, setBulkToggling] = useState(false);

  // Reference masthead & theme controls
  const [festHeading, setFestHeading] = useState(settings.festName);
  const [festMotto, setFestMotto] = useState(settings.tagline);
  const [gazetteTitle, setGazetteTitle] = useState('OFFICIAL RESULTS');
  const [pdfTheme, setPdfTheme] = useState<'crimson' | 'bw'>('crimson');
  const [includeBreakdown, setIncludeBreakdown] = useState(true);
  const [includeGrandTotal, setIncludeGrandTotal] = useState(true);
  const [includeSignatures, setIncludeSignatures] = useState(false);
  const [onePerPage, setOnePerPage] = useState(false);
  const [hiddenResultCols, setHiddenResultCols] = useState<ResultColKey[]>([]);
  const [hiddenGrandCols, setHiddenGrandCols] = useState<GrandTotalColKey[]>([]);
  const [exporting, setExporting] = useState(false);

  const isCrimson = pdfTheme === 'crimson';

  const handleToggleResultCol = (key: ResultColKey) => {
    setHiddenResultCols((prev) => {
      const { next, blocked } = toggleHiddenPdfColumn(prev, key, RESULT_COLUMNS.length);
      if (blocked) notify('At least one column must remain visible.', 'warning');
      return next;
    });
  };

  const handleToggleGrandCol = (key: GrandTotalColKey) => {
    setHiddenGrandCols((prev) => {
      const { next, blocked } = toggleHiddenPdfColumn(prev, key, GRAND_TOTAL_COLUMNS.length);
      if (blocked) notify('At least one column must remain visible.', 'warning');
      return next;
    });
  };

  const previewResultCols = useMemo(
    () => computePdfColumns(RESULT_COLUMNS, hiddenResultCols, 0, 100),
    [hiddenResultCols]
  );

  const previewGrandCols = useMemo(
    () => computePdfColumns(GRAND_TOTAL_COLUMNS, hiddenGrandCols, 0, 100),
    [hiddenGrandCols]
  );

  // Select all published results initially when loaded
  useEffect(() => {
    setSelectedIds((prev) => {
      const validPrev = prev.filter((id) => results.some((r) => r.id === id));
      if (validPrev.length > 0) return validPrev;
      return results.map((r) => r.id);
    });
  }, [results]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return results
      .filter((r) => {
        if (catFilter !== 'All' && r.category !== catFilter) return false;
        if (typeFilter !== 'All' && r.itemType !== typeFilter) return false;
        if (visibilityFilter === 'Public' && r.isPublic === false) return false;
        if (visibilityFilter === 'Hidden' && r.isPublic !== false) return false;
        if (!q) return true;
        return r.programName.toLowerCase().includes(q) || r.category.toLowerCase().includes(q);
      })
      .sort((a, b) => a.programName.localeCompare(b.programName));
  }, [results, catFilter, typeFilter, visibilityFilter, search]);

  const selectedResults: ProgramResult[] = useMemo(() => {
    const idSet = new Set(selectedIds);
    return results
      .filter((r) => idSet.has(r.id))
      .sort((a, b) => a.programName.localeCompare(b.programName));
  }, [results, selectedIds]);

  const publicSelectedResults: ProgramResult[] = useMemo(
    () => selectedResults.filter((r) => r.isPublic !== false),
    [selectedResults]
  );

  const hiddenSelectedCount = selectedResults.length - publicSelectedResults.length;

  const publicResults: ProgramResult[] = useMemo(
    () => results.filter((r) => r.isPublic !== false),
    [results]
  );

  const publicCount = publicResults.length;
  const hiddenTotalCount = results.length - publicCount;

  // Grand Total strictly for PUBLIC SHOWN selected programs (used in PDF & A4 preview table)
  const grandTotalSummary = useMemo(() => {
    const teamMap = new Map<
      string,
      {
        teamId: string;
        teamName: string;
        entries: number;
        individualPoints: number;
        groupPoints: number;
        totalPoints: number;
      }
    >();

    for (const t of teams) {
      teamMap.set(t.id, {
        teamId: t.id,
        teamName: t.name,
        entries: 0,
        individualPoints: 0,
        groupPoints: 0,
        totalPoints: 0,
      });
    }

    let totalPoints = 0;
    let totalEntries = 0;
    let totalIndividualPoints = 0;
    let totalGroupPoints = 0;
    let noResultCount = 0;

    for (const res of publicSelectedResults) {
      if (res.entries.length === 0) {
        noResultCount += 1;
        continue;
      }
      for (const entry of res.entries) {
        totalPoints += entry.totalPoints;
        totalEntries += 1;
        if (res.itemType === 'Individual') {
          totalIndividualPoints += entry.totalPoints;
        } else {
          totalGroupPoints += entry.totalPoints;
        }
        const existing = teamMap.get(entry.teamId) || {
          teamId: entry.teamId,
          teamName: entry.teamName,
          entries: 0,
          individualPoints: 0,
          groupPoints: 0,
          totalPoints: 0,
        };
        existing.entries += 1;
        if (res.itemType === 'Individual') {
          existing.individualPoints += entry.totalPoints;
        } else {
          existing.groupPoints += entry.totalPoints;
        }
        existing.totalPoints += entry.totalPoints;
        teamMap.set(entry.teamId, existing);
      }
    }

    const teamRows = Array.from(teamMap.values()).sort(
      (a, b) => b.totalPoints - a.totalPoints || a.teamName.localeCompare(b.teamName)
    );

    return {
      totalPoints,
      totalEntries,
      totalIndividualPoints,
      totalGroupPoints,
      noResultCount,
      teamRows,
    };
  }, [publicSelectedResults, teams]);

  // Live preview of EVERY team's current PUBLIC point status across all published results
  const livePublicPreview = useMemo(() => {
    const teamMap = new Map<
      string,
      {
        teamId: string;
        teamName: string;
        accentColor: string;
        publicPoints: number;
        hiddenPoints: number;
        publicEntries: number;
      }
    >();

    for (const t of teams) {
      teamMap.set(t.id, {
        teamId: t.id,
        teamName: t.name,
        accentColor: t.accentColor || '#15803D',
        publicPoints: 0,
        hiddenPoints: 0,
        publicEntries: 0,
      });
    }

    let totalPublicPoints = 0;
    let totalHiddenPoints = 0;
    let totalPublicInd = 0;
    let totalPublicGrp = 0;
    let totalPublicEntries = 0;
    let publicNoResultCount = 0;

    for (const res of results) {
      const isPublic = res.isPublic !== false;
      if (isPublic && res.entries.length === 0) {
        publicNoResultCount += 1;
        continue;
      }
      for (const entry of res.entries) {
        const existing = teamMap.get(entry.teamId) || {
          teamId: entry.teamId,
          teamName: entry.teamName,
          accentColor: '#64748B',
          publicPoints: 0,
          hiddenPoints: 0,
          publicEntries: 0,
        };
        if (isPublic) {
          existing.publicPoints += entry.totalPoints;
          existing.publicEntries += 1;
          totalPublicPoints += entry.totalPoints;
          totalPublicEntries += 1;
          if (res.itemType === 'Individual') {
            totalPublicInd += entry.totalPoints;
          } else {
            totalPublicGrp += entry.totalPoints;
          }
        } else {
          existing.hiddenPoints += entry.totalPoints;
          totalHiddenPoints += entry.totalPoints;
        }
        teamMap.set(entry.teamId, existing);
      }
    }

    const teamRows = Array.from(teamMap.values()).sort(
      (a, b) => b.publicPoints - a.publicPoints || a.teamName.localeCompare(b.teamName)
    );

    return {
      totalPublicPoints,
      totalHiddenPoints,
      totalPublicInd,
      totalPublicGrp,
      totalPublicEntries,
      publicNoResultCount,
      teamRows,
    };
  }, [results, teams]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const r of filteredList) next.add(r.id);
      return Array.from(next);
    });
  };

  const clearSelection = () => {
    setSelectedIds([]);
  };

  const handleTogglePublic = async (res: ProgramResult) => {
    const nextPublic = res.isPublic === false;
    setTogglingId(res.id);
    try {
      await setProgramResultPublic(res.id, nextPublic);
      notify(
        nextPublic
          ? `"${res.programName}" is now shown on the public Results section.`
          : `"${res.programName}" is now hidden from the public Results section.`,
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update public visibility.', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleBulkVisibility = async (isPublic: boolean) => {
    if (selectedResults.length === 0) {
      notify('Select at least one program first.', 'warning');
      return;
    }
    setBulkToggling(true);
    try {
      await setMultipleProgramResultsPublic(
        selectedResults.map((r) => r.id),
        isPublic
      );
      notify(
        isPublic
          ? `${selectedResults.length} program${selectedResults.length === 1 ? '' : 's'} shown on public Results.`
          : `${selectedResults.length} program${selectedResults.length === 1 ? '' : 's'} hidden from public Results.`,
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update public visibility.', 'error');
    } finally {
      setBulkToggling(false);
    }
  };

  /**
   * Generates Results.pdf matching the Schedule.pdf collegiate timetable aesthetic with Anek Malayalam masthead.
   */
  const handleDownloadPdf = async () => {
    if (selectedResults.length === 0) {
      notify('Select at least one published program to export.', 'warning');
      return;
    }

    setExporting(true);
    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const pageW = 210;
      const pageH = 297;
      const marginX = 9;
      const contentW = pageW - marginX * 2; // 192 mm
      const xRight = marginX + contentW;
      const bottomLimitY = pageH - 11;

      const primaryRGB: [number, number, number] = isCrimson ? [176, 0, 0] : [0, 0, 0];
      const dashedRGB: [number, number, number] = isCrimson ? [196, 54, 54] : [80, 80, 80];
      const tintRGB: [number, number, number] = isCrimson ? [252, 232, 232] : [236, 236, 236];
      const colorHex = isCrimson ? '#B00000' : '#000000';
      const textRGB: [number, number, number] = [18, 18, 18];

      const h1Title = festHeading.trim() || settings.festName;
      const h2Motto = festMotto.trim() || settings.tagline;
      const labelTitle = gazetteTitle.trim();

      const setSolid = (width = 0.45) => {
        doc.setLineDashPattern([], 0);
        doc.setDrawColor(...primaryRGB);
        doc.setLineWidth(width);
      };

      const setDashed = () => {
        doc.setDrawColor(...dashedRGB);
        doc.setLineWidth(0.2);
        doc.setLineDashPattern([0.9, 0.8], 0);
      };

      const drawPillAt = (cx: number, maxW: number, startY: number, pillText: string, compact = false): number => {
        doc.setFont('times', 'bold');
        doc.setFontSize(compact ? 7.4 : 9.6);
        let label = pillText;
        const allowedTextW = maxW - (compact ? 6 : 14);
        while (label.length > 10 && doc.getTextWidth(label) > allowedTextW) {
          label = `${label.slice(0, -4)}...`;
        }
        const textW = doc.getTextWidth(label);
        const pillW = Math.min(maxW - 1, Math.max(compact ? 46 : 82, textW + (compact ? 7 : 14)));
        const pillH = compact ? 5.2 : 7.0;
        const pillX = cx - pillW / 2;
        setSolid(compact ? 0.28 : 0.34);
        doc.roundedRect(pillX, startY, pillW, pillH, pillH / 2, pillH / 2, 'S');
        doc.setTextColor(...primaryRGB);
        doc.text(label, cx, startY + (compact ? 3.65 : 4.7), { align: 'center' });
        return startY + pillH + (compact ? 1.8 : 4.2);
      };

      const drawProgramPill = (startY: number, pillText: string): number =>
        drawPillAt(pageW / 2, contentW, startY, pillText, false);

      let y = await drawAnekMalayalamMasthead(doc, {
        h1: h1Title,
        h2: h2Motto,
        label: labelTitle,
        pageW,
        contentW,
        startY: 8,
        colorHex,
        primaryRGB,
      });

      const drawCompactProgramBlock = (res: ProgramResult, boxX: number, boxW: number, startY: number): number => {
        const cols = computePdfColumns(RESULT_COLUMNS, hiddenResultCols, boxX, boxW);
        const xEnd = boxX + boxW;

        let cy = drawPillAt(
          boxX + boxW / 2,
          boxW,
          startY,
          `${res.programName} — ${res.category} (${res.itemType === 'Individual' ? 'Ind' : 'Grp'})`,
          true
        );

        const tableTopY = cy;
        const headerH = 5.0;
        doc.setFillColor(...primaryRGB);
        doc.rect(boxX, cy, boxW, headerH, 'F');
        setSolid(0.35);
        doc.rect(boxX, cy, boxW, headerH, 'S');
        doc.setFont('times', 'bold');
        doc.setFontSize(6.6);
        doc.setTextColor(255, 255, 255);
        cols.forEach((col) => {
          doc.text(RESULT_COMPACT_HEADER[col.key], col.x + col.width / 2, cy + 3.45, { align: 'center' });
        });
        cy += headerH;

        if (res.entries.length === 0) {
          const emptyRowH = 7.4;
          doc.setFillColor(...tintRGB);
          doc.rect(boxX, cy, boxW, emptyRowH, 'F');
          doc.setFont('times', 'italic');
          doc.setFontSize(6.6);
          doc.setTextColor(...textRGB);
          doc.text(NO_RESULT_MESSAGE, boxX + boxW / 2, cy + 4.5, { align: 'center' });
          cy += emptyRowH;
        } else {
          res.entries.forEach((entry, rowIdx) => {
            const namesJoined = entry.candidateNames.join(', ').toUpperCase();
            const chestsJoined = entry.chestNumbers.join(', ').toUpperCase();
            const teamUpper = entry.teamName.toUpperCase();

            doc.setFont('times', 'normal');
            doc.setFontSize(6.5);
            const wrappedByKey = new Map<ResultColKey, string[]>();
            let maxLines = 1;
            cols.forEach((col) => {
              if (col.key === 'participant') {
                const lines = doc.splitTextToSize(namesJoined, Math.max(6, col.width - 2.2)) as string[];
                wrappedByKey.set('participant', lines);
                maxLines = Math.max(maxLines, lines.length);
              } else if (col.key === 'chest') {
                const lines = doc.splitTextToSize(chestsJoined, Math.max(5, col.width - 1.6)) as string[];
                wrappedByKey.set('chest', lines);
                maxLines = Math.max(maxLines, lines.length);
              } else if (col.key === 'team') {
                const lines = doc.splitTextToSize(teamUpper, Math.max(6, col.width - 2.0)) as string[];
                wrappedByKey.set('team', lines);
                maxLines = Math.max(maxLines, lines.length);
              }
            });

            const lineH = 2.65;
            const hasPointsCol = cols.some((c) => c.key === 'points');
            const rowH = Math.max(includeBreakdown && hasPointsCol ? 5.9 : 4.8, maxLines * lineH + 1.9);

            const isWinner = entry.position === 1;
            if (isWinner) {
              doc.setFillColor(...tintRGB);
              doc.rect(boxX, cy, boxW, rowH, 'F');
              if (rowIdx > 0) {
                setSolid(0.3);
                doc.line(boxX, cy, xEnd, cy);
              }
              setSolid(0.3);
              doc.line(boxX, cy + rowH, xEnd, cy + rowH);
            } else if (rowIdx > 0) {
              setDashed();
              doc.line(boxX, cy, xEnd, cy);
            }

            setDashed();
            cols.forEach((col, cIdx) => {
              if (cIdx > 0) doc.line(col.x, cy, col.x, cy + rowH);
            });
            doc.setLineDashPattern([], 0);

            doc.setTextColor(...textRGB);
            const vMid = cy + rowH / 2 + 0.9;

            cols.forEach((col) => {
              switch (col.key) {
                case 'rank':
                  doc.setFont('times', isWinner ? 'bold' : 'normal');
                  doc.setFontSize(6.5);
                  doc.text(positionLabel(entry.position), col.x + col.width / 2, vMid, { align: 'center' });
                  break;
                case 'chest': {
                  const chestLines = wrappedByKey.get('chest') || [chestsJoined];
                  doc.setFont('times', 'normal');
                  doc.setFontSize(6.2);
                  const chStart = cy + (rowH - chestLines.length * lineH) / 2 + 2.0;
                  chestLines.forEach((ln, i) =>
                    doc.text(ln, col.x + col.width / 2, chStart + i * lineH, { align: 'center' })
                  );
                  break;
                }
                case 'participant': {
                  const nameLines = wrappedByKey.get('participant') || [namesJoined];
                  doc.setFont('times', isWinner ? 'bold' : 'normal');
                  doc.setFontSize(6.5);
                  const nmStart = cy + (rowH - nameLines.length * lineH) / 2 + 2.0;
                  nameLines.forEach((ln, i) => doc.text(ln, col.x + 1.1, nmStart + i * lineH));
                  break;
                }
                case 'team': {
                  const teamLines = wrappedByKey.get('team') || [teamUpper];
                  doc.setFont('times', 'normal');
                  doc.setFontSize(6.2);
                  const tmStart = cy + (rowH - teamLines.length * lineH) / 2 + 2.0;
                  teamLines.forEach((ln, i) => doc.text(ln, col.x + 1.0, tmStart + i * lineH));
                  break;
                }
                case 'grade':
                  doc.setFont('times', entry.grade === 'A' ? 'bold' : 'normal');
                  doc.setFontSize(6.5);
                  doc.text(entry.grade === 'None' ? '—' : entry.grade, col.x + col.width / 2, vMid, {
                    align: 'center',
                  });
                  break;
                case 'points':
                  if (includeBreakdown) {
                    doc.setFont('times', 'bold');
                    doc.setFontSize(6.5);
                    doc.text(`${entry.totalPoints}`, col.x + col.width / 2, cy + rowH / 2 - 0.15, {
                      align: 'center',
                    });
                    doc.setFont('times', 'normal');
                    doc.setFontSize(5.3);
                    doc.text(
                      `(${entry.positionPoints}+${entry.gradePoints})`,
                      col.x + col.width / 2,
                      cy + rowH / 2 + 2.15,
                      { align: 'center' }
                    );
                  } else {
                    doc.setFont('times', 'bold');
                    doc.setFontSize(6.5);
                    doc.text(`${entry.totalPoints}`, col.x + col.width / 2, vMid, { align: 'center' });
                  }
                  break;
              }
            });

            cy += rowH;
          });
        }

        setSolid(0.38);
        doc.rect(boxX, tableTopY, boxW, cy - tableTopY, 'S');
        return cy;
      };

      const estimateCompactBlockHeight = (res: ProgramResult, boxW: number): number => {
        const cols = computePdfColumns(RESULT_COLUMNS, hiddenResultCols, 0, boxW);
        const hasPointsCol = cols.some((c) => c.key === 'points');
        let h = 5.2 + 1.8 + 5.0; // pill + gap + header
        if (res.entries.length === 0) return h + 7.4;
        doc.setFont('times', 'normal');
        doc.setFontSize(6.5);
        for (const entry of res.entries) {
          let maxLines = 1;
          cols.forEach((col) => {
            if (col.key === 'participant') {
              maxLines = Math.max(
                maxLines,
                (doc.splitTextToSize(entry.candidateNames.join(', ').toUpperCase(), Math.max(6, col.width - 2.2)) as string[]).length
              );
            } else if (col.key === 'chest') {
              maxLines = Math.max(
                maxLines,
                (doc.splitTextToSize(entry.chestNumbers.join(', ').toUpperCase(), Math.max(5, col.width - 1.6)) as string[]).length
              );
            } else if (col.key === 'team') {
              maxLines = Math.max(
                maxLines,
                (doc.splitTextToSize(entry.teamName.toUpperCase(), Math.max(6, col.width - 2.0)) as string[]).length
              );
            }
          });
          h += Math.max(includeBreakdown && hasPointsCol ? 5.9 : 4.8, maxLines * 2.65 + 1.9);
        }
        return h;
      };

      if (!onePerPage) {
        // 2-Column Compact Gazette Grid — cleanly fits 10+ programmes per A4 page
        const colGap = 5;
        const colW = (contentW - colGap) / 2; // 93.5 mm
        const rowGap = 4.2;

        for (let i = 0; i < selectedResults.length; i += 2) {
          const leftRes = selectedResults[i];
          const rightRes = selectedResults[i + 1];
          const estLeft = estimateCompactBlockHeight(leftRes, colW);
          const estRight = rightRes ? estimateCompactBlockHeight(rightRes, colW) : 0;
          const rowEst = Math.max(estLeft, estRight);

          if (i > 0 && y + rowEst > bottomLimitY) {
            doc.addPage();
            y = 11;
          }

          const leftEndY = drawCompactProgramBlock(leftRes, marginX, colW, y);
          const rightEndY = rightRes
            ? drawCompactProgramBlock(rightRes, marginX + colW + colGap, colW, y)
            : leftEndY;

          y = Math.max(leftEndY, rightEndY) + rowGap;
        }
      } else {
        // Full-width One Programme Per Page layout
        const cols = computePdfColumns(RESULT_COLUMNS, hiddenResultCols, marginX, contentW);
        const hasPointsCol = cols.some((c) => c.key === 'points');

        const drawTableHeader = (startY: number): number => {
          const headerH = 8.2;
          doc.setFillColor(...primaryRGB);
          doc.rect(marginX, startY, contentW, headerH, 'F');
          setSolid(0.55);
          doc.rect(marginX, startY, contentW, headerH, 'S');
          doc.setFont('times', 'bold');
          doc.setFontSize(9.2);
          doc.setTextColor(255, 255, 255);
          cols.forEach((col) => {
            doc.text(col.label, col.x + col.width / 2, startY + 5.4, { align: 'center' });
          });
          return startY + headerH;
        };

        selectedResults.forEach((res, idx) => {
          const pillLabel = `${res.programName} — ${res.category} (${res.itemType})`;
          if (idx > 0) {
            doc.addPage();
            y = 14;
          }

          y = drawProgramPill(y, pillLabel);
          let tableTopY = y;
          y = drawTableHeader(y);

          const closeTableFrame = (bottomY: number) => {
            setSolid(0.55);
            doc.rect(marginX, tableTopY, contentW, bottomY - tableTopY, 'S');
          };

          if (res.entries.length === 0) {
            const emptyRowH = 12;
            doc.setFillColor(...tintRGB);
            doc.rect(marginX, y, contentW, emptyRowH, 'F');
            doc.setFont('times', 'italic');
            doc.setFontSize(9.5);
            doc.setTextColor(...textRGB);
            doc.text(NO_RESULT_MESSAGE, pageW / 2, y + 7.2, { align: 'center' });
            y += emptyRowH;
          } else {
            res.entries.forEach((entry, rowIdx) => {
              const namesJoined = entry.candidateNames.join(', ').toUpperCase();
              const chestsJoined = entry.chestNumbers.join(', ').toUpperCase();
              const teamUpper = entry.teamName.toUpperCase();

              doc.setFont('times', 'normal');
              doc.setFontSize(8.8);
              const wrappedByKey = new Map<ResultColKey, string[]>();
              let maxTextLines = includeBreakdown && hasPointsCol ? 2 : 1;
              cols.forEach((col) => {
                if (col.key === 'participant') {
                  const lines = doc.splitTextToSize(namesJoined, Math.max(8, col.width - 4.5)) as string[];
                  wrappedByKey.set('participant', lines);
                  maxTextLines = Math.max(maxTextLines, lines.length);
                } else if (col.key === 'chest') {
                  const lines = doc.splitTextToSize(chestsJoined, Math.max(6, col.width - 3.5)) as string[];
                  wrappedByKey.set('chest', lines);
                  maxTextLines = Math.max(maxTextLines, lines.length);
                } else if (col.key === 'team') {
                  const lines = doc.splitTextToSize(teamUpper, Math.max(8, col.width - 4.5)) as string[];
                  wrappedByKey.set('team', lines);
                  maxTextLines = Math.max(maxTextLines, lines.length);
                }
              });

              const rowH = Math.max(7.6, maxTextLines * 4.0 + 3.2);

              if (y + rowH > bottomLimitY) {
                closeTableFrame(y);
                doc.addPage();
                y = drawProgramPill(14, `${res.programName} (Continued)`);
                tableTopY = y;
                y = drawTableHeader(y);
              }

              const isWinner = entry.position === 1;
              if (isWinner) {
                doc.setFillColor(...tintRGB);
                doc.rect(marginX, y, contentW, rowH, 'F');
                if (rowIdx > 0) {
                  setSolid(0.45);
                  doc.line(marginX, y, xRight, y);
                }
                setSolid(0.45);
                doc.line(marginX, y + rowH, xRight, y + rowH);
              } else if (rowIdx > 0) {
                setDashed();
                doc.line(marginX, y, xRight, y);
              }

              setDashed();
              cols.forEach((col, cIdx) => {
                if (cIdx > 0) doc.line(col.x, y, col.x, y + rowH);
              });
              doc.setLineDashPattern([], 0);

              doc.setTextColor(...textRGB);
              const vMid = y + rowH / 2 + 1.1;

              cols.forEach((col) => {
                switch (col.key) {
                  case 'rank':
                    doc.setFont('times', isWinner ? 'bold' : 'normal');
                    doc.setFontSize(8.8);
                    doc.text(positionLabel(entry.position), col.x + col.width / 2, vMid, { align: 'center' });
                    break;
                  case 'chest': {
                    const chestLines = wrappedByKey.get('chest') || [chestsJoined];
                    doc.setFont('times', 'normal');
                    doc.setFontSize(8.5);
                    const chestStartY = y + (rowH - chestLines.length * 3.9) / 2 + 2.9;
                    chestLines.forEach((ln, i) =>
                      doc.text(ln, col.x + col.width / 2, chestStartY + i * 3.9, { align: 'center' })
                    );
                    break;
                  }
                  case 'participant': {
                    const nameLines = wrappedByKey.get('participant') || [namesJoined];
                    doc.setFont('times', isWinner ? 'bold' : 'normal');
                    doc.setFontSize(8.8);
                    const nameStartY = y + (rowH - nameLines.length * 4.0) / 2 + 3.0;
                    nameLines.forEach((ln, i) => doc.text(ln, col.x + 2.2, nameStartY + i * 4.0));
                    break;
                  }
                  case 'team': {
                    const teamLines = wrappedByKey.get('team') || [teamUpper];
                    doc.setFont('times', 'normal');
                    doc.setFontSize(8.6);
                    const teamStartY = y + (rowH - teamLines.length * 4.0) / 2 + 3.0;
                    teamLines.forEach((ln, i) => doc.text(ln, col.x + 2.2, teamStartY + i * 4.0));
                    break;
                  }
                  case 'grade':
                    doc.setFont('times', entry.grade === 'A' ? 'bold' : 'normal');
                    doc.setFontSize(8.8);
                    doc.text(entry.grade === 'None' ? '—' : entry.grade, col.x + col.width / 2, vMid, {
                      align: 'center',
                    });
                    break;
                  case 'points':
                    if (includeBreakdown) {
                      doc.setFont('times', 'bold');
                      doc.setFontSize(8.8);
                      doc.text(`${entry.totalPoints} PTS`, col.x + col.width / 2, y + rowH / 2 - 0.3, {
                        align: 'center',
                      });
                      doc.setFont('times', 'normal');
                      doc.setFontSize(7.4);
                      doc.text(
                        `(${entry.positionPoints}+${entry.gradePoints})`,
                        col.x + col.width / 2,
                        y + rowH / 2 + 3.0,
                        { align: 'center' }
                      );
                    } else {
                      doc.setFont('times', 'bold');
                      doc.setFontSize(8.8);
                      doc.text(`${entry.totalPoints} PTS`, col.x + col.width / 2, vMid, { align: 'center' });
                    }
                    break;
                }
              });

              y += rowH;
            });
          }

          closeTableFrame(y);
        });
      }

      // Grand Total strictly for PUBLIC SHOWN Selected Programmes
      if (includeGrandTotal && publicSelectedResults.length > 0) {
        const gCols = computePdfColumns(GRAND_TOTAL_COLUMNS, hiddenGrandCols, marginX, contentW);
        const summaryRowsCount = Math.max(1, grandTotalSummary.teamRows.length);
        const estimatedH = 12 + 8.2 + summaryRowsCount * 7.6 + 8.5;
        if (y + 6 + estimatedH > bottomLimitY) {
          doc.addPage();
          y = 14;
        } else {
          y += 6;
        }

        y = drawProgramPill(
          y,
          `Grand Total — ${publicSelectedResults.length} Public Programme${publicSelectedResults.length === 1 ? '' : 's'}`
        );

        const gTableTopY = y;
        const gHeaderH = 8.2;
        doc.setFillColor(...primaryRGB);
        doc.rect(marginX, y, contentW, gHeaderH, 'F');
        setSolid(0.55);
        doc.rect(marginX, y, contentW, gHeaderH, 'S');
        doc.setFont('times', 'bold');
        doc.setFontSize(9.0);
        doc.setTextColor(255, 255, 255);
        gCols.forEach((col) => {
          doc.text(col.label, col.x + col.width / 2, y + 5.4, { align: 'center' });
        });
        y += gHeaderH;

        if (grandTotalSummary.teamRows.length === 0) {
          const emptyH = 10;
          doc.setFont('times', 'italic');
          doc.setFontSize(9.0);
          doc.setTextColor(...textRGB);
          doc.text('No points awarded across the selected programmes.', pageW / 2, y + 6.3, {
            align: 'center',
          });
          y += emptyH;
        } else {
          grandTotalSummary.teamRows.forEach((row, rIdx) => {
            const rowH = 7.6;
            if (rIdx > 0) {
              setDashed();
              doc.line(marginX, y, xRight, y);
            }
            setDashed();
            gCols.forEach((col, cIdx) => {
              if (cIdx > 0) doc.line(col.x, y, col.x, y + rowH);
            });
            doc.setLineDashPattern([], 0);

            const vMid = y + rowH / 2 + 1.1;
            doc.setTextColor(...textRGB);
            gCols.forEach((col) => {
              switch (col.key) {
                case 'rank':
                  doc.setFont('times', rIdx === 0 ? 'bold' : 'normal');
                  doc.setFontSize(8.8);
                  doc.text(`${rIdx + 1}`, col.x + col.width / 2, vMid, { align: 'center' });
                  break;
                case 'team':
                  doc.setFont('times', rIdx === 0 ? 'bold' : 'normal');
                  doc.setFontSize(8.8);
                  doc.text(row.teamName.toUpperCase(), col.x + 2.5, vMid);
                  break;
                case 'entries':
                  doc.setFont('times', 'normal');
                  doc.setFontSize(8.8);
                  doc.text(`${row.entries}`, col.x + col.width / 2, vMid, { align: 'center' });
                  break;
                case 'individual':
                  doc.setFont('times', 'normal');
                  doc.setFontSize(8.8);
                  doc.text(`${row.individualPoints}`, col.x + col.width / 2, vMid, { align: 'center' });
                  break;
                case 'group':
                  doc.setFont('times', 'normal');
                  doc.setFontSize(8.8);
                  doc.text(`${row.groupPoints}`, col.x + col.width / 2, vMid, { align: 'center' });
                  break;
                case 'total':
                  doc.setFont('times', 'bold');
                  doc.setFontSize(8.8);
                  doc.text(`${row.totalPoints} PTS`, col.x + col.width / 2, vMid, { align: 'center' });
                  break;
              }
            });
            y += rowH;
          });
        }

        // Bold Grand Total Footer Row
        const totalRowH = 8.4;
        doc.setFillColor(...tintRGB);
        doc.rect(marginX, y, contentW, totalRowH, 'F');
        setSolid(0.45);
        doc.line(marginX, y, xRight, y);

        const leadingLabelCols = gCols.filter((c) => c.key === 'rank' || c.key === 'team');
        const numericCols = gCols.filter((c) => c.key !== 'rank' && c.key !== 'team');

        setDashed();
        if (leadingLabelCols.length > 0) {
          numericCols.forEach((col) => doc.line(col.x, y, col.x, y + totalRowH));
        } else {
          gCols.forEach((col, cIdx) => {
            if (cIdx > 0) doc.line(col.x, y, col.x, y + totalRowH);
          });
        }
        doc.setLineDashPattern([], 0);

        const gtMid = y + totalRowH / 2 + 1.1;
        doc.setFont('times', 'bold');
        doc.setFontSize(9.2);
        doc.setTextColor(...primaryRGB);
        if (leadingLabelCols.length > 0) {
          doc.text('GRAND TOTAL', leadingLabelCols[0].x + 3, gtMid);
        }
        numericCols.forEach((col) => {
          const valText =
            col.key === 'entries'
              ? `${grandTotalSummary.totalEntries}`
              : col.key === 'individual'
                ? `${grandTotalSummary.totalIndividualPoints}`
                : col.key === 'group'
                  ? `${grandTotalSummary.totalGroupPoints}`
                  : `${grandTotalSummary.totalPoints} PTS`;
          const prefix = leadingLabelCols.length === 0 ? 'TOTAL: ' : '';
          doc.text(`${prefix}${valText}`, col.x + col.width / 2, gtMid, { align: 'center' });
        });
        y += totalRowH;

        setSolid(0.55);
        doc.rect(marginX, gTableTopY, contentW, y - gTableTopY, 'S');
      }

      // Official Signature Block (Optional)
      if (includeSignatures) {
        if (y > bottomLimitY - 22) {
          doc.addPage();
          y = 24;
        }
        const sigY = Math.max(y + 14, bottomLimitY - 10);
        const sigLabels = ['CONTROLLER OF RESULTS', 'FESTIVAL CONVENER'];
        const colW = contentW / sigLabels.length;
        setSolid(0.35);
        doc.setFont('times', 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(...primaryRGB);
        sigLabels.forEach((lbl, i) => {
          const sx = marginX + i * colW + 14;
          const ex = marginX + (i + 1) * colW - 14;
          doc.line(sx, sigY, ex, sigY);
          doc.text(lbl, (sx + ex) / 2, sigY + 4.4, { align: 'center' });
        });
      }

      doc.save('Results.pdf');
      notify(`Downloaded Results.pdf (${selectedResults.length} program${selectedResults.length === 1 ? '' : 's'})!`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to generate PDF.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = () => {
    if (selectedResults.length === 0) {
      notify('Select at least one published program to print.', 'warning');
      return;
    }
    window.print();
  };

  const accentText = isCrimson ? 'text-[#B00000]' : 'text-black';
  const accentBorder = isCrimson ? 'border-[#B00000]' : 'border-black';
  const dashedBorder = isCrimson ? 'border-[#C84B4B]' : 'border-neutral-600';
  const headerBg = isCrimson ? 'bg-[#B00000]' : 'bg-black';
  const bandBg = isCrimson ? 'bg-[#FCE8E8]' : 'bg-neutral-200';

  return (
    <div className="space-y-6">
      {/* Selection & Configuration Toolbar (Hidden during Print) */}
      <div className="no-print grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Program Picker & Public Results Visibility Manager */}
        <div className="xl:col-span-7 rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Select Programs ({selectedResults.length} of {results.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Choose programs for Results.pdf &amp; Grand Total, or toggle Public visibility ({publicCount} shown on public Results).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={selectAllVisible}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Select All Visible
              </button>
              <button
                type="button"
                onClick={clearSelection}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search program..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:outline-none"
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-cyan-600 focus:outline-none"
            >
              <option value="All">All Categories</option>
              {settings.categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as ItemType | 'All')}
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-cyan-600 focus:outline-none"
            >
              <option value="All">All Item Types</option>
              <option value="Individual">Individual</option>
              <option value="Group">Group</option>
            </select>
            <select
              value={visibilityFilter}
              onChange={(e) => setVisibilityFilter(e.target.value as 'All' | 'Public' | 'Hidden')}
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-cyan-600 focus:outline-none"
            >
              <option value="All">All Visibility</option>
              <option value="Public">Public Only</option>
              <option value="Hidden">Hidden Only</option>
            </select>
          </div>

          {results.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs">
              <span className="text-slate-600 font-medium">
                Public Results Section:
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={bulkToggling || selectedResults.length === 0}
                  onClick={() => handleBulkVisibility(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Show Selected</span>
                </button>
                <button
                  type="button"
                  disabled={bulkToggling || selectedResults.length === 0}
                  onClick={() => handleBulkVisibility(false)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  <span>Hide Selected</span>
                </button>
              </div>
            </div>
          )}

          {results.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              No published results available yet. Publish at least one program in Adjudicate &amp; Publish first.
            </div>
          ) : (
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-200 rounded-lg border border-slate-200">
              {filteredList.map((res) => {
                const checked = selectedIds.includes(res.id);
                const isNoResult = res.entries.length === 0;
                const isHidden = res.isPublic === false;
                const progPts = res.entries.reduce((sum, e) => sum + e.totalPoints, 0);
                return (
                  <div
                    key={res.id}
                    className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 transition-colors ${
                      checked ? 'bg-rose-50/70' : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSelect(res.id)}
                      className="flex flex-1 items-center gap-3 min-w-0 text-left cursor-pointer"
                    >
                      {checked ? (
                        <CheckSquare className="h-4 w-4 text-[#B00000] shrink-0" />
                      ) : (
                        <Square className="h-4 w-4 text-slate-400 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-medium text-slate-900 truncate">{res.programName}</p>
                          {isNoResult && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-800">
                              No Result
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          {res.category} · {res.itemType} ·{' '}
                          {isNoResult ? '0 pts' : `${res.entries.length} entries · ${progPts} pts`}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={togglingId === res.id}
                      onClick={() => handleTogglePublic(res)}
                      title={
                        isHidden
                          ? 'Hidden from public Results. Click to show.'
                          : 'Visible on public Results. Click to hide.'
                      }
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold shrink-0 transition-colors disabled:opacity-50 cursor-pointer ${
                        isHidden
                          ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      }`}
                    >
                      {isHidden ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Hidden</span>
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Public</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
              {filteredList.length === 0 && (
                <div className="p-5 text-center text-xs text-slate-500">
                  No published programs match this filter.
                </div>
              )}
            </div>
          )}

          {/* Live Public Point Status & Grand Total (Public Shown Programs Only) */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h4 className="font-display text-sm font-bold text-slate-900">
                  Live Public Point Status &amp; Grand Total
                </h4>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  {publicCount} public shown program{publicCount === 1 ? '' : 's'}
                  {hiddenTotalCount > 0
                    ? ` · ${hiddenTotalCount} hidden excluded`
                    : ''}
                  {livePublicPreview.publicNoResultCount > 0
                    ? ` · ${livePublicPreview.publicNoResultCount} No Result`
                    : ''}
                  {' · '}
                  {livePublicPreview.totalPublicEntries} scored{' '}
                  {livePublicPreview.totalPublicEntries === 1 ? 'entry' : 'entries'}
                </p>
              </div>
              <div className="text-right font-mono-num">
                <div className="text-2xl font-extrabold text-[#15803D] leading-none">
                  {livePublicPreview.totalPublicPoints}{' '}
                  <span className="text-xs font-bold uppercase">pts</span>
                </div>
                <div className="text-[10.5px] text-slate-500 mt-0.5">
                  Ind {livePublicPreview.totalPublicInd} + Grp {livePublicPreview.totalPublicGrp}
                </div>
              </div>
            </div>

            {livePublicPreview.teamRows.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-2 pt-2.5 border-t border-emerald-200/80">
                {livePublicPreview.teamRows.map((row, idx) => (
                  <div
                    key={row.teamId}
                    className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200/80 bg-white px-3 py-2 text-xs shadow-2xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono-num text-slate-400 shrink-0">#{idx + 1}</span>
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: row.accentColor }}
                        aria-hidden="true"
                      />
                      <span className="font-semibold text-slate-900 truncate">{row.teamName}</span>
                    </div>
                    <div className="text-right font-mono-num shrink-0">
                      <span className="font-bold text-[#15803D]">{row.publicPoints} pts</span>
                      {row.hiddenPoints > 0 && (
                        <span className="ml-1.5 text-[10px] font-medium text-amber-700">
                          (-{row.hiddenPoints} hidden)
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {hiddenTotalCount > 0 && (
              <p className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200/80 rounded-lg px-3 py-1.5">
                Live preview reflects public standings only. {hiddenTotalCount} hidden program
                {hiddenTotalCount === 1 ? ' is' : 's are'} excluded ({livePublicPreview.totalHiddenPoints} pts hidden).
              </p>
            )}
          </div>
        </div>

        {/* Right: A4 Portrait Reference Export Settings */}
        <div className="xl:col-span-5 rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-200 pb-3.5">
            <FileText className="h-5 w-5 text-[#B00000]" />
            <div>
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Results.pdf &amp; Print Studio
              </h3>
              <p className="text-xs text-slate-500">
                2-column compact A4 grid (fits 10+ programs per page)
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">H1 — Fest Name</label>
              <input
                type="text"
                maxLength={120}
                value={festHeading}
                onChange={(e) => setFestHeading(e.target.value)}
                className={`w-full ${INPUT_CLS}`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">H2 — Motto / Pool &amp; Section</label>
              <input
                type="text"
                maxLength={180}
                value={festMotto}
                onChange={(e) => setFestMotto(e.target.value)}
                className={`w-full ${INPUT_CLS}`}
              />
            </div>
            <div>
              <label htmlFor="gazette-heading" className="block text-xs font-medium text-slate-700 mb-1">
                Document Label
              </label>
              <input
                id="gazette-heading"
                type="text"
                maxLength={80}
                value={gazetteTitle}
                onChange={(e) => setGazetteTitle(e.target.value)}
                className={`w-full ${INPUT_CLS}`}
              />
            </div>

            <div className="pt-1">
              <div className="inline-flex w-full items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setPdfTheme('crimson')}
                  className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    pdfTheme === 'crimson' ? 'bg-[#B00000] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Crimson Classic
                </button>
                <button
                  type="button"
                  onClick={() => setPdfTheme('bw')}
                  className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    pdfTheme === 'bw' ? 'bg-black text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Black &amp; White
                </button>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeBreakdown}
                  onChange={(e) => setIncludeBreakdown(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                />
                <span>Show Position + Grade point breakdown</span>
              </label>

              <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeGrandTotal}
                  onChange={(e) => setIncludeGrandTotal(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                />
                <span>
                  Include Grand Total summary (public shown programs only
                  {hiddenSelectedCount > 0 ? ` · ${hiddenSelectedCount} hidden excluded` : ''})
                </span>
              </label>

              <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeSignatures}
                  onChange={(e) => setIncludeSignatures(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                />
                <span>Include Controller &amp; Convener signature block</span>
              </label>

              <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onePerPage}
                  onChange={(e) => setOnePerPage(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                />
                <span>Start each program on a new A4 page</span>
              </label>
            </div>

            <div className="space-y-2 pt-1">
              <PdfColumnSelector
                label="Result Table Columns (click × to delete)"
                columns={RESULT_COLUMNS}
                hiddenKeys={hiddenResultCols}
                onToggle={handleToggleResultCol}
                onReset={() => setHiddenResultCols([])}
              />
              {includeGrandTotal && (
                <PdfColumnSelector
                  label="Grand Total Columns (click × to delete)"
                  columns={GRAND_TOTAL_COLUMNS}
                  hiddenKeys={hiddenGrandCols}
                  onToggle={handleToggleGrandCol}
                  onReset={() => setHiddenGrandCols([])}
                />
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              disabled={exporting || selectedResults.length === 0}
              onClick={handleDownloadPdf}
              className={`flex-1 inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold text-white transition-colors disabled:opacity-50 cursor-pointer ${
                isCrimson ? 'bg-[#B00000] hover:bg-[#8E0000]' : 'bg-slate-900 hover:bg-black'
              }`}
            >
              <Download className="h-4 w-4" />
              <span>{exporting ? 'Generating PDF...' : 'Download Results.pdf'}</span>
            </button>

            <button
              type="button"
              disabled={selectedResults.length === 0}
              onClick={handlePrint}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-900 bg-white px-4 py-2.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>Print A4</span>
            </button>
          </div>
        </div>
      </div>

      {/* LIVE A4 PORTRAIT PREVIEW & PRINT SHEET (EXACT REFERENCE DESIGN) */}
      <div className="flex justify-center">
        <article
          aria-label="A4 Portrait Official Results"
          className={`print-only-sheet ${isCrimson ? 'print-preserve-color ' : ''}w-full max-w-[794px] bg-white shadow-xl border border-slate-300 px-6 py-8 sm:px-10 sm:py-10 print:shadow-none print:border-0 print:px-4 print:py-4 font-serif`}
        >
          {selectedResults.length === 0 ? (
            <div className="border border-dashed border-slate-400 py-14 text-center">
              <FileText className="mx-auto h-7 w-7 text-slate-500" />
              <p className="mt-2 text-sm font-bold uppercase tracking-wider text-slate-700">
                No Published Programs Selected
              </p>
            </div>
          ) : (
            <div className="space-y-8">
              {/* Centered Reference Masthead (Shown ONCE at Top of Page in Anek Malayalam) */}
              <header className="text-center space-y-1">
                <h1 className={`font-anek-malayalam text-4xl sm:text-5xl font-extrabold uppercase tracking-wide leading-tight ${accentText}`}>
                  {festHeading.trim() || settings.festName}
                </h1>
                {(festMotto.trim() || settings.tagline) && (
                  <h2 className={`font-anek-malayalam text-xs sm:text-sm font-semibold uppercase tracking-widest leading-snug max-w-2xl mx-auto ${accentText}`}>
                    {festMotto.trim() || settings.tagline}
                  </h2>
                )}
                {gazetteTitle.trim() && (
                  <p className={`font-anek-malayalam text-lg sm:text-xl font-bold uppercase tracking-wide leading-snug pt-1 ${accentText}`}>
                    {gazetteTitle.trim()}
                  </p>
                )}
              </header>

              {/* Program Result Tables (2-Column Compact Grid fits 10+ per A4 page) */}
              <div
                className={
                  onePerPage
                    ? 'space-y-8'
                    : 'grid grid-cols-1 md:grid-cols-2 gap-x-3 gap-y-4 items-start'
                }
              >
                {selectedResults.map((res, idx) => (
                  <section
                    key={res.id}
                    className={`print-break-inside-avoid ${
                      onePerPage
                        ? `space-y-4 ${idx > 0 ? 'print-page-break pt-2' : ''}`
                        : 'space-y-1.5'
                    }`}
                  >
                    {/* Centered Rounded Capsule Program Pill */}
                    <div className="flex justify-center">
                      <span
                        className={`inline-block max-w-full truncate rounded-full border ${accentBorder} text-center ${accentText} ${
                          onePerPage
                            ? 'px-7 py-1 text-sm sm:text-base font-medium'
                            : 'px-3 py-0.5 text-[10.5px] font-bold leading-snug'
                        }`}
                      >
                        {res.programName} — {res.category} ({onePerPage ? res.itemType : res.itemType === 'Individual' ? 'Ind' : 'Grp'})
                      </span>
                    </div>

                    {/* Reference 6-Column Results Table */}
                    <div className="overflow-x-auto">
                      <table
                        className={`w-full border-collapse ${
                          onePerPage
                            ? `border-2 ${accentBorder} text-xs sm:text-[13px]`
                            : `border ${accentBorder} text-[9.5px] leading-tight`
                        } text-neutral-900`}
                      >
                        <thead>
                          <tr className={`${headerBg} text-white font-bold`}>
                            {previewResultCols.map((col) => (
                              <th
                                key={col.key}
                                style={{ width: `${col.percent}%` }}
                                className={`${
                                  onePerPage
                                    ? col.key === 'participant' || col.key === 'team'
                                      ? 'py-2.5 px-3'
                                      : 'py-2.5 px-2'
                                    : col.key === 'grade'
                                      ? 'py-1 px-0.5'
                                      : col.key === 'participant' || col.key === 'team'
                                        ? 'py-1 px-1.5'
                                        : 'py-1 px-1'
                                } text-center`}
                              >
                                {onePerPage ? col.label : RESULT_COMPACT_HEADER[col.key]}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {res.entries.length === 0 ? (
                            <tr className={`${bandBg}`}>
                              <td
                                colSpan={previewResultCols.length}
                                className={`${onePerPage ? 'py-4 px-4' : 'py-2 px-2 text-[9px]'} text-center italic text-neutral-800`}
                              >
                                {NO_RESULT_MESSAGE}
                              </td>
                            </tr>
                          ) : (
                            res.entries.map((entry, rowIdx) => {
                              const isWinner = entry.position === 1;
                              const isLast = rowIdx === res.entries.length - 1;
                              const rowBorderB = isLast ? '' : `border-b border-dashed ${dashedBorder}`;
                              const padCell = onePerPage ? 'py-2 px-2' : 'py-1 px-1';
                              const padText = onePerPage ? 'py-2 px-3' : 'py-1 px-1.5';

                              return (
                                <tr
                                  key={`${res.id}-${entry.registrationId}-${rowIdx}`}
                                  className={`print-break-inside-avoid ${
                                    isWinner ? `${bandBg} border-y ${accentBorder}` : 'bg-white'
                                  }`}
                                >
                                  {previewResultCols.map((col, cIdx) => {
                                    const rightBorder =
                                      cIdx < previewResultCols.length - 1
                                        ? `border-r border-dashed ${dashedBorder}`
                                        : '';
                                    const bottomBorder = isWinner ? '' : rowBorderB;

                                    switch (col.key) {
                                      case 'rank':
                                        return (
                                          <td
                                            key={col.key}
                                            className={`${padCell} text-center align-middle whitespace-nowrap ${rightBorder} ${
                                              isWinner ? 'font-bold' : ''
                                            } ${bottomBorder}`}
                                          >
                                            {positionLabel(entry.position)}
                                          </td>
                                        );
                                      case 'chest':
                                        return (
                                          <td
                                            key={col.key}
                                            className={`${padCell} text-center align-middle uppercase ${rightBorder} ${bottomBorder}`}
                                          >
                                            {entry.chestNumbers.join(', ')}
                                          </td>
                                        );
                                      case 'participant':
                                        return (
                                          <td
                                            key={col.key}
                                            className={`${padText} text-left align-middle uppercase ${rightBorder} ${
                                              isWinner ? 'font-bold' : ''
                                            } ${bottomBorder}`}
                                          >
                                            {entry.candidateNames.join(', ')}
                                          </td>
                                        );
                                      case 'team':
                                        return (
                                          <td
                                            key={col.key}
                                            className={`${padText} text-left align-middle uppercase ${rightBorder} ${bottomBorder}`}
                                          >
                                            {entry.teamName}
                                          </td>
                                        );
                                      case 'grade':
                                        return (
                                          <td
                                            key={col.key}
                                            className={`${padCell} text-center align-middle whitespace-nowrap ${rightBorder} ${
                                              entry.grade === 'A' ? 'font-bold' : ''
                                            } ${bottomBorder}`}
                                          >
                                            {entry.grade === 'None' ? '—' : entry.grade}
                                          </td>
                                        );
                                      case 'points':
                                        return (
                                          <td
                                            key={col.key}
                                            className={`${padCell} text-center align-middle whitespace-nowrap ${rightBorder} ${bottomBorder}`}
                                          >
                                            <div className="font-bold">
                                              {onePerPage ? `${entry.totalPoints} PTS` : entry.totalPoints}
                                            </div>
                                            {includeBreakdown && (
                                              <div className={`${onePerPage ? 'text-[10.5px]' : 'text-[8px]'} text-neutral-600`}>
                                                ({entry.positionPoints}+{entry.gradePoints})
                                              </div>
                                            )}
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
                    </div>
                  </section>
                ))}

              </div>

              {/* Grand Total of PUBLIC SHOWN Selected Programmes Summary Table */}
              {includeGrandTotal && publicSelectedResults.length > 0 && (
                <section className="print-break-inside-avoid space-y-3 pt-4">
                  <div className="flex justify-center">
                    <span
                      className={`inline-block rounded-full border ${accentBorder} px-7 py-1 text-sm sm:text-base font-medium text-center ${accentText}`}
                    >
                      Grand Total — {publicSelectedResults.length} Public Programme
                      {publicSelectedResults.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table
                      className={`w-full border-collapse border-2 ${accentBorder} text-xs sm:text-[13px] text-neutral-900`}
                    >
                        <thead>
                          <tr className={`${headerBg} text-white font-bold`}>
                            {previewGrandCols.map((col) => (
                              <th
                                key={col.key}
                                style={{ width: `${col.percent}%` }}
                                className={`py-2.5 ${col.key === 'team' ? 'px-3' : 'px-2'} text-center`}
                              >
                                {col.label}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {grandTotalSummary.teamRows.length === 0 ? (
                            <tr className="bg-white">
                              <td
                                colSpan={previewGrandCols.length}
                                className="py-4 px-4 text-center italic text-neutral-700"
                              >
                                No points awarded across the selected programmes.
                              </td>
                            </tr>
                          ) : (
                            grandTotalSummary.teamRows.map((row, rIdx) => {
                              const isLast = rIdx === grandTotalSummary.teamRows.length - 1;
                              const rowBorderB = isLast ? '' : `border-b border-dashed ${dashedBorder}`;
                              return (
                                <tr key={row.teamId} className="bg-white">
                                  {previewGrandCols.map((col, cIdx) => {
                                    const rightBorder =
                                      cIdx < previewGrandCols.length - 1
                                        ? `border-r border-dashed ${dashedBorder}`
                                        : '';
                                    switch (col.key) {
                                      case 'rank':
                                        return (
                                          <td
                                            key={col.key}
                                            className={`py-2 px-2 text-center ${rightBorder} ${
                                              rIdx === 0 ? 'font-bold' : ''
                                            } ${rowBorderB}`}
                                          >
                                            {rIdx + 1}
                                          </td>
                                        );
                                      case 'team':
                                        return (
                                          <td
                                            key={col.key}
                                            className={`py-2 px-3 text-left uppercase ${rightBorder} ${
                                              rIdx === 0 ? 'font-bold' : ''
                                            } ${rowBorderB}`}
                                          >
                                            {row.teamName}
                                          </td>
                                        );
                                      case 'entries':
                                        return (
                                          <td
                                            key={col.key}
                                            className={`py-2 px-2 text-center ${rightBorder} ${rowBorderB}`}
                                          >
                                            {row.entries}
                                          </td>
                                        );
                                      case 'individual':
                                        return (
                                          <td
                                            key={col.key}
                                            className={`py-2 px-2 text-center ${rightBorder} ${rowBorderB}`}
                                          >
                                            {row.individualPoints}
                                          </td>
                                        );
                                      case 'group':
                                        return (
                                          <td
                                            key={col.key}
                                            className={`py-2 px-2 text-center ${rightBorder} ${rowBorderB}`}
                                          >
                                            {row.groupPoints}
                                          </td>
                                        );
                                      case 'total':
                                        return (
                                          <td
                                            key={col.key}
                                            className={`py-2 px-2 text-center font-bold ${rightBorder} ${rowBorderB}`}
                                          >
                                            {row.totalPoints} PTS
                                          </td>
                                        );
                                    }
                                  })}
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                        <tfoot>
                          {(() => {
                            const leadingCols = previewGrandCols.filter(
                              (c) => c.key === 'rank' || c.key === 'team'
                            );
                            const numericCols = previewGrandCols.filter(
                              (c) => c.key !== 'rank' && c.key !== 'team'
                            );
                            return (
                              <tr className={`${bandBg} border-t ${accentBorder} font-bold ${accentText}`}>
                                {leadingCols.length > 0 && (
                                  <td
                                    colSpan={leadingCols.length}
                                    className="py-2.5 px-3 text-left uppercase tracking-wide"
                                  >
                                    Grand Total
                                  </td>
                                )}
                                {numericCols.map((col, idx) => {
                                  const leftBorder =
                                    leadingCols.length > 0 || idx > 0
                                      ? `border-l border-dashed ${dashedBorder}`
                                      : '';
                                  const val =
                                    col.key === 'entries'
                                      ? grandTotalSummary.totalEntries
                                      : col.key === 'individual'
                                        ? grandTotalSummary.totalIndividualPoints
                                        : col.key === 'group'
                                          ? grandTotalSummary.totalGroupPoints
                                          : `${grandTotalSummary.totalPoints} PTS`;
                                  return (
                                    <td
                                      key={col.key}
                                      className={`py-2.5 px-2 text-center ${leftBorder}`}
                                    >
                                      {leadingCols.length === 0 ? `Total: ${val}` : val}
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })()}
                        </tfoot>
                      </table>
                    </div>
                  </section>
                )}

              {/* Official Signature Footer (Optional) */}
              {includeSignatures && (
                <footer className="print-break-inside-avoid pt-10 grid grid-cols-2 gap-12 text-center">
                  {['Controller of Results', 'Festival Convener'].map((roleTitle) => (
                    <div key={roleTitle} className="space-y-1.5">
                      <div className={`mx-auto w-52 h-6 border-b ${accentBorder}`} />
                      <p className={`text-[11px] font-bold uppercase tracking-[0.12em] ${accentText}`}>
                        {roleTitle}
                      </p>
                    </div>
                  ))}
                </footer>
              )}
            </div>
          )}
        </article>
      </div>
    </div>
  );
}
