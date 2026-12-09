import { useEffect, useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import { CheckSquare, Download, FileText, Printer, Search, Square } from 'lucide-react';
import { useFestival } from '../context/FestivalContext';
import { useToast } from '../context/ToastContext';
import { drawAnekMalayalamMasthead } from '../lib/pdfMastheadFont';
import type { ItemType, ProgramResult } from '../types/festival';

const INPUT_CLS =
  'rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:outline-none';

function positionLabel(pos: number): string {
  if (pos === 1) return '1ST';
  if (pos === 2) return '2ND';
  if (pos === 3) return '3RD';
  return 'GRADE';
}

export function AdminResultsPrintSheet() {
  const { results, settings } = useFestival();
  const { notify } = useToast();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [catFilter, setCatFilter] = useState<string>('All');
  const [typeFilter, setTypeFilter] = useState<ItemType | 'All'>('All');
  const [search, setSearch] = useState('');

  // Reference masthead & theme controls
  const [festHeading, setFestHeading] = useState(settings.festName);
  const [festMotto, setFestMotto] = useState(settings.tagline);
  const [gazetteTitle, setGazetteTitle] = useState('OFFICIAL RESULTS');
  const [pdfTheme, setPdfTheme] = useState<'crimson' | 'bw'>('crimson');
  const [includeBreakdown, setIncludeBreakdown] = useState(true);
  const [includeSignatures, setIncludeSignatures] = useState(false);
  const [onePerPage, setOnePerPage] = useState(false);
  const [exporting, setExporting] = useState(false);

  const isCrimson = pdfTheme === 'crimson';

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
        if (!q) return true;
        return r.programName.toLowerCase().includes(q) || r.category.toLowerCase().includes(q);
      })
      .sort((a, b) => a.programName.localeCompare(b.programName));
  }, [results, catFilter, typeFilter, search]);

  const selectedResults: ProgramResult[] = useMemo(() => {
    const idSet = new Set(selectedIds);
    return results
      .filter((r) => idSet.has(r.id))
      .sort((a, b) => a.programName.localeCompare(b.programName));
  }, [results, selectedIds]);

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
      const marginX = 13;
      const contentW = pageW - marginX * 2; // 184 mm
      const xRight = marginX + contentW;
      const bottomLimitY = pageH - 15;

      const primaryRGB: [number, number, number] = isCrimson ? [176, 0, 0] : [0, 0, 0];
      const dashedRGB: [number, number, number] = isCrimson ? [196, 54, 54] : [80, 80, 80];
      const tintRGB: [number, number, number] = isCrimson ? [252, 232, 232] : [236, 236, 236];
      const colorHex = isCrimson ? '#B00000' : '#000000';
      const textRGB: [number, number, number] = [18, 18, 18];

      // Column widths summing to 184 mm
      const colRankW = 18;
      const colChestW = 26;
      const colCandW = 60;
      const colTeamW = 40;
      const colGradeW = 16;
      const colPtsW = contentW - (colRankW + colChestW + colCandW + colTeamW + colGradeW); // 24 mm

      const xRank = marginX;
      const xChest = xRank + colRankW;
      const xCand = xChest + colChestW;
      const xTeam = xCand + colCandW;
      const xGrade = xTeam + colTeamW;
      const xPts = xGrade + colGradeW;

      const h1Title = festHeading.trim() || settings.festName;
      const h2Motto = festMotto.trim() || settings.tagline;
      const labelTitle = gazetteTitle.trim();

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

      const drawProgramPill = (startY: number, pillText: string): number => {
        doc.setFont('times', 'normal');
        doc.setFontSize(10.5);
        const textW = doc.getTextWidth(pillText);
        const pillW = Math.min(contentW - 6, Math.max(82, textW + 16));
        const pillH = 7.4;
        const pillX = (pageW - pillW) / 2;
        setSolid(0.32);
        doc.roundedRect(pillX, startY, pillW, pillH, 3.7, 3.7, 'S');
        doc.setTextColor(...primaryRGB);
        doc.text(pillText, pageW / 2, startY + 5.0, { align: 'center' });
        return startY + pillH + 5.0;
      };

      const drawTableHeader = (startY: number): number => {
        const headerH = 8.2;
        doc.setFillColor(...primaryRGB);
        doc.rect(marginX, startY, contentW, headerH, 'F');
        setSolid(0.55);
        doc.rect(marginX, startY, contentW, headerH, 'S');

        doc.setFont('times', 'bold');
        doc.setFontSize(9.2);
        doc.setTextColor(255, 255, 255);
        doc.text('Rank', xRank + colRankW / 2, startY + 5.4, { align: 'center' });
        doc.text('Chest No.', xChest + colChestW / 2, startY + 5.4, { align: 'center' });
        doc.text('Participant(s)', xCand + colCandW / 2, startY + 5.4, { align: 'center' });
        doc.text('Team / House', xTeam + colTeamW / 2, startY + 5.4, { align: 'center' });
        doc.text('Grade', xGrade + colGradeW / 2, startY + 5.4, { align: 'center' });
        doc.text('Points', xPts + colPtsW / 2, startY + 5.4, { align: 'center' });
        return startY + headerH;
      };

      let y = await drawAnekMalayalamMasthead(doc, {
        h1: h1Title,
        h2: h2Motto,
        label: labelTitle,
        pageW,
        contentW,
        startY: 11,
        colorHex,
        primaryRGB,
      });

      selectedResults.forEach((res, idx) => {
        const pillLabel = `${res.programName} — ${res.category} (${res.itemType})`;
        if (idx > 0) {
          if (onePerPage) {
            doc.addPage();
            y = 16;
          } else {
            y += 8;
            if (y + 34 > bottomLimitY) {
              doc.addPage();
              y = 16;
            }
          }
        }

        y = drawProgramPill(y, pillLabel);
        let tableTopY = y;
        y = drawTableHeader(y);

        const closeTableFrame = (bottomY: number) => {
          setSolid(0.55);
          doc.rect(marginX, tableTopY, contentW, bottomY - tableTopY, 'S');
        };

        res.entries.forEach((entry, rowIdx) => {
          const namesJoined = entry.candidateNames.join(', ').toUpperCase();
          const chestsJoined = entry.chestNumbers.join(', ').toUpperCase();
          const teamUpper = entry.teamName.toUpperCase();

          doc.setFont('times', 'normal');
          doc.setFontSize(8.8);
          const nameLines = doc.splitTextToSize(namesJoined, colCandW - 4.5) as string[];
          const chestLines = doc.splitTextToSize(chestsJoined, colChestW - 3.5) as string[];
          const teamLines = doc.splitTextToSize(teamUpper, colTeamW - 4.5) as string[];

          const maxTextLines = Math.max(nameLines.length, chestLines.length, teamLines.length, includeBreakdown ? 2 : 1);
          const rowH = Math.max(7.6, maxTextLines * 4.0 + 3.2);

          if (y + rowH > bottomLimitY) {
            closeTableFrame(y);
            doc.addPage();
            y = drawProgramPill(16, `${res.programName} (Continued)`);
            tableTopY = y;
            y = drawTableHeader(y);
          }

          // Highlight 1st Place band softly in blush/light gray matching reference highlight rows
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

          // Dashed vertical column separators
          setDashed();
          doc.line(xChest, y, xChest, y + rowH);
          doc.line(xCand, y, xCand, y + rowH);
          doc.line(xTeam, y, xTeam, y + rowH);
          doc.line(xGrade, y, xGrade, y + rowH);
          doc.line(xPts, y, xPts, y + rowH);
          doc.setLineDashPattern([], 0);

          // Texts
          doc.setTextColor(...textRGB);
          const vMid = y + rowH / 2 + 1.1;

          // Rank
          doc.setFont('times', isWinner ? 'bold' : 'normal');
          doc.setFontSize(8.8);
          doc.text(positionLabel(entry.position), xRank + colRankW / 2, vMid, { align: 'center' });

          // Chest No.
          doc.setFont('times', 'normal');
          doc.setFontSize(8.5);
          const chestStartY = y + (rowH - chestLines.length * 3.9) / 2 + 2.9;
          chestLines.forEach((ln, i) => doc.text(ln, xChest + colChestW / 2, chestStartY + i * 3.9, { align: 'center' }));

          // Participant(s)
          doc.setFont('times', isWinner ? 'bold' : 'normal');
          doc.setFontSize(8.8);
          const nameStartY = y + (rowH - nameLines.length * 4.0) / 2 + 3.0;
          nameLines.forEach((ln, i) => doc.text(ln, xCand + 2.2, nameStartY + i * 4.0));

          // Team / House
          doc.setFont('times', 'normal');
          doc.setFontSize(8.6);
          const teamStartY = y + (rowH - teamLines.length * 4.0) / 2 + 3.0;
          teamLines.forEach((ln, i) => doc.text(ln, xTeam + 2.2, teamStartY + i * 4.0));

          // Grade
          doc.setFont('times', entry.grade === 'A' ? 'bold' : 'normal');
          doc.setFontSize(8.8);
          doc.text(entry.grade === 'None' ? '—' : entry.grade, xGrade + colGradeW / 2, vMid, { align: 'center' });

          // Points
          if (includeBreakdown) {
            doc.setFont('times', 'bold');
            doc.setFontSize(8.8);
            doc.text(`${entry.totalPoints} PTS`, xPts + colPtsW / 2, y + rowH / 2 - 0.3, { align: 'center' });
            doc.setFont('times', 'normal');
            doc.setFontSize(7.4);
            doc.text(`(${entry.positionPoints}+${entry.gradePoints})`, xPts + colPtsW / 2, y + rowH / 2 + 3.0, {
              align: 'center',
            });
          } else {
            doc.setFont('times', 'bold');
            doc.setFontSize(8.8);
            doc.text(`${entry.totalPoints} PTS`, xPts + colPtsW / 2, vMid, { align: 'center' });
          }

          y += rowH;
        });

        closeTableFrame(y);
      });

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
        {/* Left: Program Picker */}
        <div className="xl:col-span-7 rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Select Programs to Include ({selectedResults.length} of {results.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Choose the published programs to include in Results.pdf and the A4 print sheet.
              </p>
            </div>
            <div className="flex items-center gap-2">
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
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
          </div>

          {results.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              No published results available yet. Publish at least one program in Adjudicate &amp; Publish first.
            </div>
          ) : (
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-200 rounded-lg border border-slate-200">
              {filteredList.map((res) => {
                const checked = selectedIds.includes(res.id);
                return (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => toggleSelect(res.id)}
                    className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors cursor-pointer ${
                      checked ? 'bg-rose-50/70' : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {checked ? (
                        <CheckSquare className="h-4 w-4 text-[#B00000] shrink-0" />
                      ) : (
                        <Square className="h-4 w-4 text-slate-400 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{res.programName}</p>
                        <p className="text-xs text-slate-500">
                          {res.category} · {res.itemType} · {res.entries.length} entries
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
              {filteredList.length === 0 && (
                <div className="p-5 text-center text-xs text-slate-500">
                  No published programs match this filter.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: A4 Portrait Reference Export Settings */}
        <div className="xl:col-span-5 rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-200 pb-3.5">
            <FileText className="h-5 w-5 text-[#B00000]" />
            <div>
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Results.pdf &amp; Print Studio
              </h3>
              <p className="text-xs text-slate-500">Matches Schedule.pdf A4 Portrait design</p>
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

              {/* Program Result Tables */}
              <div className="space-y-8">
                {selectedResults.map((res, idx) => (
                  <section
                    key={res.id}
                    className={`space-y-4 ${onePerPage && idx > 0 ? 'print-page-break pt-2' : ''}`}
                  >
                    {/* Centered Rounded Capsule Program Pill */}
                    <div className="flex justify-center">
                      <span
                        className={`inline-block rounded-full border ${accentBorder} px-7 py-1 text-sm sm:text-base font-medium text-center ${accentText}`}
                      >
                        {res.programName} — {res.category} ({res.itemType})
                      </span>
                    </div>

                    {/* Reference 6-Column Results Table */}
                    <div className="overflow-x-auto">
                      <table
                        className={`w-full border-collapse border-2 ${accentBorder} text-xs sm:text-[13px] text-neutral-900`}
                      >
                        <thead>
                          <tr className={`${headerBg} text-white font-bold`}>
                            <th className="py-2.5 px-2 text-center w-[10%]">Rank</th>
                            <th className="py-2.5 px-2 text-center w-[14%]">Chest No.</th>
                            <th className="py-2.5 px-3 text-center">Participant(s)</th>
                            <th className="py-2.5 px-3 text-center w-[22%]">Team / House</th>
                            <th className="py-2.5 px-2 text-center w-[9%]">Grade</th>
                            <th className="py-2.5 px-2 text-center w-[13%]">Points</th>
                          </tr>
                        </thead>
                        <tbody>
                          {res.entries.map((entry, rowIdx) => {
                            const isWinner = entry.position === 1;
                            const isLast = rowIdx === res.entries.length - 1;
                            const rowBorderB = isLast ? '' : `border-b border-dashed ${dashedBorder}`;

                            return (
                              <tr
                                key={`${res.id}-${entry.registrationId}-${rowIdx}`}
                                className={`print-break-inside-avoid ${
                                  isWinner ? `${bandBg} border-y ${accentBorder}` : 'bg-white'
                                }`}
                              >
                                <td
                                  className={`py-2 px-2 text-center align-middle whitespace-nowrap border-r border-dashed ${dashedBorder} ${
                                    isWinner ? 'font-bold' : ''
                                  } ${isWinner ? '' : rowBorderB}`}
                                >
                                  {positionLabel(entry.position)}
                                </td>
                                <td
                                  className={`py-2 px-2 text-center align-middle uppercase border-r border-dashed ${dashedBorder} ${
                                    isWinner ? '' : rowBorderB
                                  }`}
                                >
                                  {entry.chestNumbers.join(', ')}
                                </td>
                                <td
                                  className={`py-2 px-3 text-left align-middle uppercase border-r border-dashed ${dashedBorder} ${
                                    isWinner ? 'font-bold' : ''
                                  } ${isWinner ? '' : rowBorderB}`}
                                >
                                  {entry.candidateNames.join(', ')}
                                </td>
                                <td
                                  className={`py-2 px-3 text-left align-middle uppercase border-r border-dashed ${dashedBorder} ${
                                    isWinner ? '' : rowBorderB
                                  }`}
                                >
                                  {entry.teamName}
                                </td>
                                <td
                                  className={`py-2 px-2 text-center align-middle whitespace-nowrap border-r border-dashed ${dashedBorder} ${
                                    entry.grade === 'A' ? 'font-bold' : ''
                                  } ${isWinner ? '' : rowBorderB}`}
                                >
                                  {entry.grade === 'None' ? '—' : entry.grade}
                                </td>
                                <td
                                  className={`py-2 px-2 text-center align-middle whitespace-nowrap ${
                                    isWinner ? '' : rowBorderB
                                  }`}
                                >
                                  <div className="font-bold">{entry.totalPoints} PTS</div>
                                  {includeBreakdown && (
                                    <div className="text-[10.5px] text-neutral-600">
                                      ({entry.positionPoints}+{entry.gradePoints})
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </section>
                ))}
              </div>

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
