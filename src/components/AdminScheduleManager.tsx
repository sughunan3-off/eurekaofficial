import React, { useMemo, useRef, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  CalendarDays,
  Check,
  Clock,
  Coffee,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  MapPin,
  Plus,
  Printer,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useFestival } from '../context/FestivalContext';
import { useToast } from '../context/ToastContext';
import { drawAnekMalayalamMasthead } from '../lib/pdfMastheadFont';
import {
  PdfColumnSelector,
  computePdfColumns,
  toggleHiddenPdfColumn,
  type PdfColumnDef,
} from './PdfColumnSelector';
import type { ScheduleEntry, ScheduleItemType } from '../types/festival';

type ScheduleColKey = 'from' | 'to' | 'code' | 'name' | 'category';

const SCHEDULE_COLUMNS: readonly PdfColumnDef<ScheduleColKey>[] = [
  { key: 'from', label: 'From', weight: 30 },
  { key: 'to', label: 'To', weight: 30 },
  { key: 'code', label: 'Code', weight: 22 },
  { key: 'name', label: 'Name', weight: 64 },
  { key: 'category', label: 'Category', weight: 38 },
];

const INPUT_CLS =
  'rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:outline-none';
const CARD_CLS = 'rounded-xl border border-slate-200 bg-white shadow-xs';

const ITEM_TYPES: ScheduleItemType[] = ['Individual', 'Group', 'Ceremony', 'General'];

export function formatTime12h(hhmm: string): string {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return hhmm || '—';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(hour12).padStart(2, '0')}:${mStr} ${suffix}`;
}

export function formatTimeRange(startTime: string, endTime: string): string {
  const start = formatTime12h(startTime);
  if (!endTime || !/^\d{2}:\d{2}$/.test(endTime)) return start;
  return `${start} – ${formatTime12h(endTime)}`;
}

export function formatScheduleDateLong(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

// Reference pill date format: "Sunday 15, November 2026"
function formatDatePillStyle(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return isoDate;
  const weekday = dt.toLocaleDateString('en-US', { weekday: 'long' });
  const month = dt.toLocaleDateString('en-US', { month: 'long' });
  return `${weekday} ${d}, ${month} ${y}`;
}

function deriveShortCode(item: ScheduleEntry, index: number): string {
  if (item.code && item.code.trim()) return item.code.trim().toUpperCase();
  const letters = (item.category || 'PR')
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase()
    .slice(0, 2)
    .padEnd(2, 'P');
  return `${letters}${index + 1}`;
}

function isHighlightBandRow(item: ScheduleEntry): boolean {
  if (item.itemType === 'Ceremony' || item.itemType === 'General') return true;
  const upper = item.programName.trim().toUpperCase();
  return /^(LUNCH|BREAK|PRAYER|RESULT|TEA BREAK|VALEDICTORY|INAUGURAL)/.test(upper);
}

interface TimetableBlock {
  kind: 'highlight' | 'group';
  startTime: string;
  items: { entry: ScheduleEntry; displayCode: string }[];
}

function buildTimetableBlocks(items: ScheduleEntry[]): TimetableBlock[] {
  const blocks: TimetableBlock[] = [];
  let seq = 0;

  for (const entry of items) {
    if (isHighlightBandRow(entry)) {
      blocks.push({
        kind: 'highlight',
        startTime: entry.startTime,
        items: [{ entry, displayCode: '' }],
      });
    } else {
      const displayCode = deriveShortCode(entry, seq);
      seq += 1;
      const last = blocks[blocks.length - 1];
      if (last && last.kind === 'group' && last.startTime === entry.startTime) {
        last.items.push({ entry, displayCode });
      } else {
        blocks.push({
          kind: 'group',
          startTime: entry.startTime,
          items: [{ entry, displayCode }],
        });
      }
    }
  }
  return blocks;
}

function normalizeTimeTo24h(raw: string): string | null {
  const s = raw.trim().toUpperCase();
  if (!s) return null;
  const m24 = s.match(/^(\d{1,2}):(\d{2})$/);
  if (m24) {
    const h = Number(m24[1]);
    const m = Number(m24[2]);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
    return null;
  }
  const m12 = s.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/);
  if (m12) {
    let h = Number(m12[1]);
    const m = Number(m12[2] || '0');
    const period = m12[3];
    if (h < 1 || h > 12 || m < 0 || m > 59) return null;
    if (period === 'PM' && h !== 12) h += 12;
    if (period === 'AM' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  return null;
}

function normalizeDateToIso(raw: string, fallbackIso: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dayMatch = s.match(/^day\s*(\d+)$/i);
  if (dayMatch) {
    const offset = Math.max(0, Number(dayMatch[1]) - 1);
    const base = new Date(`${fallbackIso}T00:00:00`);
    if (!Number.isNaN(base.getTime())) {
      base.setDate(base.getDate() + offset);
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`;
    }
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`;
  }
  return null;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((ch === ',' || ch === '\t' || ch === '|') && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function getBaseFestDate(eventStartIso: string): string {
  const dt = new Date(eventStartIso);
  if (!Number.isNaN(dt.getTime())) {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
  }
  return '2026-12-18';
}

function addMinutesToTime(hhmm: string, mins: number): string {
  const [h, m] = hhmm.split(':').map(Number);
  const total = Math.min(23 * 60 + 55, h * 60 + m + mins);
  const nh = Math.floor(total / 60);
  const nm = total % 60;
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`;
}

export function AdminScheduleManager() {
  const {
    settings,
    programs,
    schedules,
    createScheduleEntry,
    updateScheduleEntry,
    deleteScheduleEntry,
    bulkAddScheduleEntries,
    clearAllScheduleEntries,
  } = useFestival();
  const { notify } = useToast();

  const baseDate = useMemo(() => getBaseFestDate(settings.eventStartIso), [settings.eventStartIso]);

  const [subTab, setSubTab] = useState<'manage' | 'print'>('manage');

  // --- Single Slot Form State ---
  const [editingId, setEditingId] = useState<string>('');
  const [selectedProgramId, setSelectedProgramId] = useState<string>('');
  const [form, setForm] = useState({
    code: '',
    programName: '',
    date: baseDate,
    startTime: '09:30',
    endTime: '11:00',
    stage: 'C.V. Raman Main Auditorium',
    category: settings.categories[0] || 'Science',
    itemType: 'Individual' as ScheduleItemType,
    notes: '',
  });
  const [savingSlot, setSavingSlot] = useState(false);

  // --- Bulk Upload State ---
  const [bulkText, setBulkText] = useState('');
  const [isBulkImporting, setIsBulkImporting] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // --- Print & PDF Studio State ---
  const [printFestName, setPrintFestName] = useState(settings.festName);
  const [printMotto, setPrintMotto] = useState(settings.tagline);
  const [printSubtitleLabel, setPrintSubtitleLabel] = useState('PROGRAMME SCHEDULE');
  const [printDayFilter, setPrintDayFilter] = useState<string>('ALL');
  const [pdfTheme, setPdfTheme] = useState<'crimson' | 'bw'>('crimson');
  const [hiddenScheduleCols, setHiddenScheduleCols] = useState<ScheduleColKey[]>([]);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const handleToggleScheduleCol = (key: ScheduleColKey) => {
    setHiddenScheduleCols((prev) => {
      const { next, blocked } = toggleHiddenPdfColumn(prev, key, SCHEDULE_COLUMNS.length);
      if (blocked) notify('At least one column must remain visible.', 'warning');
      return next;
    });
  };

  const previewScheduleCols = useMemo(
    () => computePdfColumns(SCHEDULE_COLUMNS, hiddenScheduleCols, 0, 100),
    [hiddenScheduleCols]
  );

  const categoryOptions = useMemo(() => {
    const list = [...settings.categories];
    if (!list.includes('General')) list.push('General');
    return list;
  }, [settings.categories]);

  const uniqueDates = useMemo(() => {
    const set = new Set<string>();
    for (const s of schedules) set.add(s.date);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [schedules]);

  const groupedAll = useMemo(() => {
    const map = new Map<string, ScheduleEntry[]>();
    for (const item of schedules) {
      const arr = map.get(item.date) || [];
      arr.push(item);
      map.set(item.date, arr);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [schedules]);

  const groupedForPrint = useMemo(() => {
    const list = printDayFilter === 'ALL' ? schedules : schedules.filter((s) => s.date === printDayFilter);
    const map = new Map<string, ScheduleEntry[]>();
    for (const item of list) {
      const arr = map.get(item.date) || [];
      arr.push(item);
      map.set(item.date, arr);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [schedules, printDayFilter]);

  const totalPrintItems = useMemo(
    () => groupedForPrint.reduce((sum, [, items]) => sum + items.length, 0),
    [groupedForPrint]
  );

  const handlePickExistingProgram = (progId: string) => {
    setSelectedProgramId(progId);
    const p = programs.find((item) => item.id === progId);
    if (!p) return;
    const prefix = (p.category || 'PR').replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 2) || 'PR';
    setForm((prev) => ({
      ...prev,
      code: prev.code || `${prefix}${schedules.length + 1}`,
      programName: p.name,
      category: p.category,
      itemType: p.itemType,
      stage: p.stage || prev.stage,
    }));
  };

  const resetForm = () => {
    setEditingId('');
    setSelectedProgramId('');
    setForm({
      code: '',
      programName: '',
      date: uniqueDates[0] || baseDate,
      startTime: '09:30',
      endTime: '11:00',
      stage: 'C.V. Raman Main Auditorium',
      category: settings.categories[0] || 'Science',
      itemType: 'Individual',
      notes: '',
    });
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSlot(true);
    try {
      if (editingId) {
        await updateScheduleEntry(editingId, form);
        notify(`Updated "${form.programName.trim()}" in schedule.`, 'success');
      } else {
        await createScheduleEntry(form);
        notify(`Added "${form.programName.trim()}" to chronological schedule.`, 'success');
      }
      resetForm();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save schedule slot.', 'error');
    } finally {
      setSavingSlot(false);
    }
  };

  const handleQuickBreakPreset = (title: string, startTime: string, endTime: string) => {
    setEditingId('');
    setSelectedProgramId('');
    setForm((prev) => ({
      ...prev,
      code: '',
      programName: title,
      startTime,
      endTime,
      stage: 'Central Campus',
      category: 'General',
      itemType: 'General',
      notes: '',
    }));
    notify(`Prepared "${title}" band — click Add to Schedule to insert.`, 'info');
  };

  const parseAndImportBulkLines = async (rawContent: string) => {
    const lines = rawContent
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !l.startsWith('#'));

    if (lines.length === 0) {
      notify('Paste at least one schedule line or choose a CSV file.', 'warning');
      return;
    }

    const parsedEntries: {
      code?: string;
      programName: string;
      date: string;
      startTime: string;
      endTime: string;
      stage: string;
      category: string;
      itemType: ScheduleItemType;
      notes: string;
    }[] = [];

    let skipped = 0;

    for (const line of lines) {
      const cols = splitCsvLine(line);
      if (cols.length < 3) {
        skipped += 1;
        continue;
      }
      if (/^date$/i.test(cols[0]) || /^from|start/i.test(cols[1])) {
        continue;
      }

      const normDate = normalizeDateToIso(cols[0], baseDate);
      const normStart = normalizeTimeTo24h(cols[1]);

      if (!normDate || !normStart) {
        skipped += 1;
        continue;
      }

      // Support BOTH formats:
      // Format A (Reference timetable): Date, From, To, Code, Name, Category [, Stage, ItemType]
      // Format B (Simple): Date, StartTime, ProgramName, Stage, Category, EndTime [, ItemType, Notes]
      const col2IsTime = normalizeTimeTo24h(cols[2]) !== null;

      if (col2IsTime && cols.length >= 5) {
        const normEnd = normalizeTimeTo24h(cols[2]) || '';
        const code = (cols[3] || '').trim().toUpperCase();
        const programName = (cols[4] || '').trim();
        const category = (cols[5] || settings.categories[0] || 'General').trim();
        const stage = (cols[6] || 'Main Auditorium').trim();
        const rawType = (cols[7] || '').trim().toLowerCase();
        let itemType: ScheduleItemType = 'Individual';
        if (rawType === 'group') itemType = 'Group';
        else if (rawType === 'ceremony') itemType = 'Ceremony';
        else if (rawType === 'general' || !code) itemType = !code ? 'General' : 'General';
        if (!programName) {
          skipped += 1;
          continue;
        }
        parsedEntries.push({
          code,
          programName,
          date: normDate,
          startTime: normStart,
          endTime: normEnd,
          stage,
          category,
          itemType,
          notes: '',
        });
      } else {
        const programName = cols[2] || '';
        if (!programName) {
          skipped += 1;
          continue;
        }
        const stage = cols[3] || 'Main Auditorium';
        const category = cols[4] || settings.categories[0] || 'General';
        const normEnd = cols[5] ? normalizeTimeTo24h(cols[5]) || '' : '';
        const rawType = (cols[6] || '').trim().toLowerCase();
        let itemType: ScheduleItemType = 'Individual';
        if (rawType === 'group') itemType = 'Group';
        else if (rawType === 'ceremony') itemType = 'Ceremony';
        else if (rawType === 'general') itemType = 'General';
        const notes = cols[7] || '';
        const code = cols[8] || '';

        parsedEntries.push({
          code,
          programName,
          date: normDate,
          startTime: normStart,
          endTime: normEnd,
          stage,
          category,
          itemType,
          notes,
        });
      }
    }

    if (parsedEntries.length === 0) {
      notify('No valid rows detected. Try: Date, From, To, Code, Name, Category', 'error');
      return;
    }

    setIsBulkImporting(true);
    try {
      const count = await bulkAddScheduleEntries(parsedEntries);
      setBulkText('');
      notify(
        skipped > 0
          ? `Uploaded ${count} schedule slot(s) (${skipped} line(s) skipped).`
          : `Successfully uploaded ${count} schedule slot(s) in chronological order!`,
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Bulk schedule upload failed.', 'error');
    } finally {
      setIsBulkImporting(false);
    }
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (text) {
        await parseAndImportBulkLines(text);
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.onerror = () => {
      notify('Could not read the uploaded file.', 'error');
    };
    reader.readAsText(file);
  };

  const handleDownloadSampleCsv = () => {
    const sample = [
      'Date,From,To,Code,Name,Category,Stage,ItemType',
      `${baseDate},08:30 AM,09:15 AM,BS1,QIRA'AH,Science,Main Auditorium,Individual`,
      `${baseDate},08:30 AM,09:15 AM,US15,PADHYAPARAYANAM,Arts,Hall B,Individual`,
      `${baseDate},08:30 AM,09:15 AM,TS12,FACE TO FACE ENG,Literary,Seminar Hall,Group`,
      `${baseDate},12:45 PM,01:00 PM,,RESULT,General,Main Auditorium,General`,
      `${baseDate},01:00 PM,02:00 PM,,LUNCH AND PRAYER BREAK,General,Campus,General`,
      `${baseDate},02:00 PM,02:55 PM,BS2,HIFZ,Science,Main Auditorium,Individual`,
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'programme-schedule-template.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notify('Downloaded sample CSV template matching the schedule columns.', 'info');
  };

  const handleSyncFromPrograms = async () => {
    const existingNames = new Set(schedules.map((s) => s.programName.trim().toLowerCase()));
    const unscheduled = programs.filter((p) => !existingNames.has(p.name.trim().toLowerCase()));

    if (unscheduled.length === 0) {
      notify('All existing festival programs are already on the schedule.', 'info');
      return;
    }

    const baseDt = new Date(`${baseDate}T00:00:00`);
    const pad = (n: number) => String(n).padStart(2, '0');

    const toCreate = unscheduled.map((p, idx) => {
      const dayMatch = p.scheduleTime.match(/day\s*(\d+)/i);
      const dayOffset = dayMatch ? Math.max(0, Number(dayMatch[1]) - 1) : Math.floor(idx / 6);
      const dt = new Date(baseDt.getTime());
      dt.setDate(dt.getDate() + dayOffset);
      const dateStr = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;

      const timeMatch = p.scheduleTime.match(/(\d{1,2}:\d{2}\s*(?:AM|PM)?)/i);
      let startTime = timeMatch ? normalizeTimeTo24h(timeMatch[1]) : null;
      if (!startTime) {
        const slotIndex = Math.floor((idx % 6) / 2);
        startTime = addMinutesToTime('09:30', slotIndex * 90);
      }
      const endTime = addMinutesToTime(startTime, 60);
      const prefix = (p.category || 'PR').replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 2) || 'PR';

      return {
        code: `${prefix}${idx + 1}`,
        programName: p.name,
        date: dateStr,
        startTime,
        endTime,
        stage: p.stage || 'Main Stage',
        category: p.category || 'General',
        itemType: p.itemType as ScheduleItemType,
        notes: '',
      };
    });

    setIsBulkImporting(true);
    try {
      const added = await bulkAddScheduleEntries(toCreate);
      notify(`Imported ${added} festival program(s) into the chronological schedule.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to sync programs.', 'error');
    } finally {
      setIsBulkImporting(false);
    }
  };

  // --- VECTOR A4 PORTRAIT PDF GENERATOR (EXACT REFERENCE DESIGN + ANEK MALAYALAM MASTHEAD) ---
  const handleDownloadPdf = async () => {
    if (totalPrintItems === 0) {
      notify('Add at least one schedule slot before exporting PDF.', 'warning');
      return;
    }

    setIsExportingPdf(true);
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageW = 210;
      const pageH = 297;
      const marginX = 13;
      const contentW = pageW - marginX * 2; // 184 mm
      const bottomLimitY = pageH - 14;

      const isCrimson = pdfTheme === 'crimson';
      const primaryRGB: [number, number, number] = isCrimson ? [176, 0, 0] : [0, 0, 0];
      const dashedRGB: [number, number, number] = isCrimson ? [196, 54, 54] : [80, 80, 80];
      const tintRGB: [number, number, number] = isCrimson ? [252, 232, 232] : [236, 236, 236];
      const colorHex = isCrimson ? '#B00000' : '#000000';
      const textRGB: [number, number, number] = [18, 18, 18];

      const cols = computePdfColumns(SCHEDULE_COLUMNS, hiddenScheduleCols, marginX, contentW);
      const colByKey = new Map(cols.map((c) => [c.key, c]));
      const timeCols = cols.filter((c) => c.key === 'from' || c.key === 'to');
      const bannerCols = cols.filter((c) => c.key !== 'from' && c.key !== 'to');
      const hasFromCol = colByKey.has('from');
      const xRight = marginX + contentW;

      const h1Title = printFestName.trim() || settings.festName;
      const h2Motto = printMotto.trim() || settings.tagline;
      const scheduleLabel = printSubtitleLabel.trim();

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

      const drawDatePill = (startY: number, dateIso: string, isContinuation = false): number => {
        const pillText = isContinuation
          ? `${formatDatePillStyle(dateIso)} (Continued)`
          : formatDatePillStyle(dateIso);
        doc.setFont('times', 'normal');
        doc.setFontSize(11);
        const textW = doc.getTextWidth(pillText);
        const pillW = Math.max(76, textW + 16);
        const pillH = 7.4;
        const pillX = (pageW - pillW) / 2;
        setSolid(0.32);
        doc.roundedRect(pillX, startY, pillW, pillH, 3.7, 3.7, 'S');
        doc.setTextColor(...primaryRGB);
        doc.text(pillText, pageW / 2, startY + 5.05, { align: 'center' });

        return startY + pillH + 5.5;
      };

      const drawTableHeader = (startY: number): number => {
        const headerH = 8.2;
        doc.setFillColor(...primaryRGB);
        doc.rect(marginX, startY, contentW, headerH, 'F');
        setSolid(0.55);
        doc.rect(marginX, startY, contentW, headerH, 'S');

        doc.setFont('times', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(255, 255, 255);
        cols.forEach((col) => {
          doc.text(col.label, col.x + col.width / 2, startY + 5.4, { align: 'center' });
        });
        return startY + headerH;
      };

      // Draw H1, H2, and Schedule Label only once at the top of Page 1 in Anek Malayalam
      let y = await drawAnekMalayalamMasthead(doc, {
        h1: h1Title,
        h2: h2Motto,
        label: scheduleLabel,
        pageW,
        contentW,
        startY: 11,
        colorHex,
        primaryRGB,
      });

      groupedForPrint.forEach(([dateKey, items], dayIdx) => {
        if (dayIdx > 0) {
          y += 8;
          // Start a fresh page if there isn't room for the date pill, header, and at least one row
          if (y + 32 > bottomLimitY) {
            doc.addPage();
            y = 16;
          }
        }
        y = drawDatePill(y, dateKey, false);
        let tableTopY = y;
        y = drawTableHeader(y);
        const blocks = buildTimetableBlocks(items);

        const closeTableFrame = (bottomY: number) => {
          setSolid(0.55);
          doc.rect(marginX, tableTopY, contentW, bottomY - tableTopY, 'S');
        };

        for (const block of blocks) {
          if (block.kind === 'highlight') {
            const entry = block.items[0].entry;
            const titleUpper = entry.programName.toUpperCase();
            const bannerW = bannerCols.reduce((sum, c) => sum + c.width, 0);
            doc.setFont('times', 'bold');
            doc.setFontSize(9.2);
            const titleLines =
              bannerCols.length > 0
                ? (doc.splitTextToSize(titleUpper, Math.max(12, bannerW - 6)) as string[])
                : [titleUpper];
            const rowH = Math.max(7.2, titleLines.length * 4.2 + 3.2);

            if (y + rowH > bottomLimitY) {
              closeTableFrame(y);
              doc.addPage();
              y = drawDatePill(16, dateKey, true);
              tableTopY = y;
              y = drawTableHeader(y);
            }

            // Soft Blush / Gray Tinted Band
            doc.setFillColor(...tintRGB);
            doc.rect(marginX, y, contentW, rowH, 'F');

            // Solid Top & Bottom Band Dividers
            setSolid(0.55);
            doc.line(marginX, y, xRight, y);
            doc.line(marginX, y + rowH, xRight, y + rowH);

            // Dashed vertical dividers between time columns and banner span
            setDashed();
            timeCols.forEach((tc, tIdx) => {
              if (tIdx > 0) doc.line(tc.x, y, tc.x, y + rowH);
            });
            if (timeCols.length > 0 && bannerCols.length > 0) {
              doc.line(bannerCols[0].x, y, bannerCols[0].x, y + rowH);
            }
            doc.setLineDashPattern([], 0);

            // Texts
            doc.setFont('times', 'normal');
            doc.setFontSize(9);
            doc.setTextColor(...textRGB);
            const midY = y + rowH / 2 + 1.1;

            timeCols.forEach((tc) => {
              const txt =
                tc.key === 'from'
                  ? formatTime12h(entry.startTime)
                  : entry.endTime
                    ? formatTime12h(entry.endTime)
                    : '—';
              doc.text(txt, tc.x + tc.width / 2, midY, { align: 'center' });
            });

            if (bannerCols.length > 0) {
              doc.setFont('times', 'normal');
              doc.setFontSize(9.5);
              const bandCenterX = bannerCols[0].x + bannerW / 2;
              const startTextY = y + (rowH - titleLines.length * 4.2) / 2 + 3.1;
              titleLines.forEach((ln, i) => {
                doc.text(ln, bandCenterX, startTextY + i * 4.2, { align: 'center' });
              });
            }

            y += rowH;
          } else {
            // Competition group sharing the same `From` startTime
            const nameCol = colByKey.get('name');
            const catCol = colByKey.get('category');

            const measuredRows = block.items.map(({ entry, displayCode }) => {
              doc.setFont('times', 'normal');
              doc.setFontSize(8.8);
              const nameLines = nameCol
                ? (doc.splitTextToSize(entry.programName.toUpperCase(), Math.max(10, nameCol.width - 5)) as string[])
                : [];
              const catLines = catCol
                ? (doc.splitTextToSize((entry.category || 'GENERAL').toUpperCase(), Math.max(10, catCol.width - 5)) as string[])
                : [];
              const maxLines = Math.max(nameLines.length, catLines.length, 1);
              const rowH = Math.max(7.2, maxLines * 4.0 + 3.2);
              return { entry, displayCode, nameLines, catLines, rowH };
            });

            let cursor = 0;
            while (cursor < measuredRows.length) {
              if (y + measuredRows[cursor].rowH > bottomLimitY) {
                closeTableFrame(y);
                doc.addPage();
                y = drawDatePill(16, dateKey, true);
                tableTopY = y;
                y = drawTableHeader(y);
              }

              const chunk: typeof measuredRows = [];
              let chunkH = 0;
              while (cursor < measuredRows.length && y + chunkH + measuredRows[cursor].rowH <= bottomLimitY) {
                chunk.push(measuredRows[cursor]);
                chunkH += measuredRows[cursor].rowH;
                cursor += 1;
              }

              const chunkStartY = y;
              const internalLineStartX =
                hasFromCol && cols.length > 1 ? cols[1].x : marginX;

              chunk.forEach((row, rIdx) => {
                const ry = y;
                const rh = row.rowH;

                if (rIdx > 0 && !(hasFromCol && cols.length === 1)) {
                  setDashed();
                  doc.line(internalLineStartX, ry, xRight, ry);
                }

                // Dashed vertical column separators
                setDashed();
                cols.forEach((col, cIdx) => {
                  if (cIdx > 0) doc.line(col.x, ry, col.x, ry + rh);
                });
                doc.setLineDashPattern([], 0);

                doc.setFont('times', 'normal');
                doc.setFontSize(8.8);
                doc.setTextColor(...textRGB);
                const vMid = ry + rh / 2 + 1.1;

                cols.forEach((col) => {
                  if (col.key === 'to') {
                    doc.text(row.entry.endTime ? formatTime12h(row.entry.endTime) : '—', col.x + col.width / 2, vMid, {
                      align: 'center',
                    });
                  } else if (col.key === 'code') {
                    doc.text(row.displayCode, col.x + col.width / 2, vMid, { align: 'center' });
                  } else if (col.key === 'name') {
                    const nameStartY = ry + (rh - row.nameLines.length * 4.0) / 2 + 3.0;
                    row.nameLines.forEach((ln, i) => {
                      doc.text(ln, col.x + 2.5, nameStartY + i * 4.0);
                    });
                  } else if (col.key === 'category') {
                    const catStartY = ry + (rh - row.catLines.length * 4.0) / 2 + 3.0;
                    row.catLines.forEach((ln, i) => {
                      doc.text(ln, col.x + 2.5, catStartY + i * 4.0);
                    });
                  }
                });

                y += rh;
              });

              // Vertically centered merged "From" time for this chunk
              const fromCol = colByKey.get('from');
              if (fromCol) {
                doc.setFont('times', 'normal');
                doc.setFontSize(8.8);
                doc.setTextColor(...textRGB);
                doc.text(
                  formatTime12h(block.startTime),
                  fromCol.x + fromCol.width / 2,
                  chunkStartY + chunkH / 2 + 1.1,
                  { align: 'center' }
                );
              }

              // Dashed full-width separator below the completed From group
              setDashed();
              doc.line(marginX, y, xRight, y);
              doc.setLineDashPattern([], 0);
            }
          }
        }

        closeTableFrame(y);
      });

      doc.save('Schedule.pdf');
      notify('Downloaded Schedule.pdf!', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'PDF generation failed.', 'error');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const isCrimson = pdfTheme === 'crimson';

  return (
    <div className="space-y-6">
      {/* Header + Sub-Tab Switcher (Hidden on Print) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900">Schedule Builder &amp; A4 Print Studio</h2>
          <p className="text-sm text-slate-500 mt-1">
            Upload, edit, or sync programme timings chronologically and export the exact A4 Portrait timetable PDF.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1 self-start">
          <button
            type="button"
            onClick={() => setSubTab('manage')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              subTab === 'manage' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            <span>Upload &amp; Edit ({schedules.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!printFestName.trim()) setPrintFestName(settings.festName);
              if (!printMotto.trim()) setPrintMotto(settings.tagline);
              setSubTab('print');
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              subTab === 'print' ? 'bg-[#B00000] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Printer className="h-3.5 w-3.5" />
            <span>A4 Print &amp; PDF</span>
          </button>
        </div>
      </div>

      {/* =======================================================
          SUB-TAB 1: SIMPLE UPLOAD & CHRONOLOGICAL SCHEDULE BUILDER
          ======================================================= */}
      {subTab === 'manage' && (
        <div className="no-print space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Left: Quick-Add / Edit Single Slot */}
            <form onSubmit={handleSaveSlot} className={`xl:col-span-7 ${CARD_CLS} p-6 space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">
                    {editingId ? 'Edit Schedule Slot' : 'Add Programme or Break Band'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Programmes sharing the same start time automatically merge in the &ldquo;From&rdquo; column of the PDF.
                  </p>
                </div>
                {editingId ? (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" /> Cancel Edit
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleQuickBreakPreset('LUNCH AND PRAYER BREAK', '13:00', '14:00')}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer"
                    >
                      <Coffee className="h-3 w-3" /> + Break Band
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickBreakPreset('RESULT', '12:45', '13:00')}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer"
                    >
                      + Result Band
                    </button>
                  </div>
                )}
              </div>

              {!editingId && programs.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Quick-Fill from Existing Festival Program (Optional)
                  </label>
                  <select
                    value={selectedProgramId}
                    onChange={(e) => handlePickExistingProgram(e.target.value)}
                    className={`w-full ${INPUT_CLS}`}
                  >
                    <option value="">— Custom event / Choose a program to auto-fill —</option>
                    {programs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.category} · {p.stage})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Code</label>
                  <input
                    type="text"
                    maxLength={24}
                    placeholder="e.g. BS1"
                    value={form.code}
                    onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                    className={`w-full font-mono-num uppercase ${INPUT_CLS}`}
                  />
                </div>

                <div className="sm:col-span-9">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Programme / Band Name *</label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    placeholder="e.g. QIRA'AH, SPEECH ENG, or LUNCH AND PRAYER BREAK"
                    value={form.programName}
                    onChange={(e) => setForm((f) => ({ ...f, programName: e.target.value }))}
                    className={`w-full ${INPUT_CLS}`}
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                    className={`w-full font-mono-num ${INPUT_CLS}`}
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1">From (Start) *</label>
                  <input
                    type="time"
                    required
                    value={form.startTime}
                    onChange={(e) => setForm((f) => ({ ...f, startTime: e.target.value }))}
                    className={`w-full font-mono-num ${INPUT_CLS}`}
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1">To (End)</label>
                  <input
                    type="time"
                    value={form.endTime}
                    onChange={(e) => setForm((f) => ({ ...f, endTime: e.target.value }))}
                    className={`w-full font-mono-num ${INPUT_CLS}`}
                  />
                </div>

                <div className="sm:col-span-5">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Stage / Venue *</label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    placeholder="e.g. Main Auditorium"
                    value={form.stage}
                    onChange={(e) => setForm((f) => ({ ...f, stage: e.target.value }))}
                    className={`w-full ${INPUT_CLS}`}
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    className={`w-full ${INPUT_CLS}`}
                  >
                    {categoryOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Row Style</label>
                  <select
                    value={form.itemType}
                    onChange={(e) => setForm((f) => ({ ...f, itemType: e.target.value as ScheduleItemType }))}
                    className={`w-full ${INPUT_CLS}`}
                  >
                    {ITEM_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t === 'General' ? 'Break / Banner' : t === 'Ceremony' ? 'Ceremony Band' : t}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-12">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Notes (Optional)</label>
                  <input
                    type="text"
                    maxLength={220}
                    placeholder="Optional stage instruction shown on public schedules page"
                    value={form.notes}
                    onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                    className={`w-full ${INPUT_CLS}`}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="submit"
                  disabled={savingSlot}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-cyan-800 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {editingId ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  <span>{savingSlot ? 'Saving...' : editingId ? 'Save Changes' : 'Add to Schedule'}</span>
                </button>
              </div>
            </form>

            {/* Right: Simple Bulk Upload Tools */}
            <div className={`xl:col-span-5 ${CARD_CLS} p-6 space-y-4`}>
              <div className="border-b border-slate-100 pb-3">
                <h3 className="font-display text-base font-bold text-slate-900">Simple Bulk Upload Tools</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Upload a CSV file, import your registered programs in one click, or paste schedule lines below.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={isBulkImporting}
                  onClick={handleSyncFromPrograms}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-cyan-200 bg-cyan-50 px-3.5 py-2.5 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4 shrink-0" />
                  <span>Import All Programs ({programs.length})</span>
                </button>

                <label className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 hover:border-cyan-500 hover:bg-slate-50 transition-colors cursor-pointer">
                  <Upload className="h-4 w-4 shrink-0 text-cyan-700" />
                  <span>Upload CSV / TXT File</span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.txt,text/csv,text/plain"
                    onChange={handleCsvFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-slate-700">Or Paste Schedule Lines</label>
                  <button
                    type="button"
                    onClick={handleDownloadSampleCsv}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-700 hover:text-cyan-900 cursor-pointer"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    <span>Sample CSV</span>
                  </button>
                </div>
                <textarea
                  rows={5}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={`Date, From, To, Code, Name, Category\n${baseDate}, 08:30 AM, 09:15 AM, BS1, QIRA'AH, Science\n${baseDate}, 08:30 AM, 09:15 AM, US15, PADHYAPARAYANAM, Arts\n${baseDate}, 01:00 PM, 02:00 PM, , LUNCH AND PRAYER BREAK, General`}
                  className={`w-full font-mono-num text-xs ${INPUT_CLS}`}
                />
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] text-slate-500">
                    Leave Code blank for full-width Break/Result bands.
                  </p>
                  <button
                    type="button"
                    disabled={isBulkImporting || !bulkText.trim()}
                    onClick={() => parseAndImportBulkLines(bulkText)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-40 shrink-0"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{isBulkImporting ? 'Importing...' : 'Import Lines'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Chronological Schedule Table */}
          <div className={`${CARD_CLS} overflow-hidden`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4 bg-slate-50/70">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Chronological Master Schedule ({schedules.length} items)
                </h3>
                <p className="text-xs text-slate-500">
                  Automatically sorted from earliest date &amp; time to latest.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSubTab('print')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#B00000] px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-800 transition-colors cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Preview &amp; Export A4 PDF</span>
                </button>
                {schedules.length > 0 && !confirmClearAll && (
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Clear All</span>
                  </button>
                )}
                {confirmClearAll && (
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs">
                    <span className="font-semibold text-rose-800">Delete all {schedules.length}?</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await clearAllScheduleEntries();
                        setConfirmClearAll(false);
                        notify('Schedule cleared.', 'info');
                      }}
                      className="rounded bg-rose-700 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-rose-800 cursor-pointer"
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] text-slate-700 cursor-pointer"
                    >
                      No
                    </button>
                  </div>
                )}
              </div>
            </div>

            {groupedAll.length === 0 ? (
              <div className="px-6 py-14 text-center space-y-2">
                <CalendarDays className="mx-auto h-8 w-8 text-slate-300" />
                <p className="text-sm font-semibold text-slate-700">No schedule items yet</p>
                <p className="text-xs text-slate-500">
                  Add a slot above, click &ldquo;Import All Programs&rdquo;, or upload a simple CSV file.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {groupedAll.map(([dateKey, items], dayIndex) => (
                  <div key={dateKey}>
                    <div className="bg-slate-900 px-6 py-2.5 flex items-center justify-between text-white">
                      <span className="font-display text-xs font-bold tracking-wider uppercase">
                        Day {String(dayIndex + 1).padStart(2, '0')} — {formatDatePillStyle(dateKey)}
                      </span>
                      <span className="font-mono-num text-[11px] text-slate-300">
                        {items.length} {items.length === 1 ? 'slot' : 'slots'}
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            <th className="px-5 py-2.5 w-44">From – To</th>
                            <th className="px-3 py-2.5 w-20">Code</th>
                            <th className="px-4 py-2.5">Programme</th>
                            <th className="px-4 py-2.5 w-32">Category</th>
                            <th className="px-4 py-2.5 w-44">Stage</th>
                            <th className="px-5 py-2.5 w-28 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {items.map((item, idx) => {
                            const isBand = isHighlightBandRow(item);
                            return (
                              <tr
                                key={item.id}
                                className={`transition-colors ${
                                  isBand ? 'bg-rose-50/70 hover:bg-rose-50' : 'hover:bg-slate-50/70'
                                }`}
                              >
                                <td className="px-5 py-3 align-top font-mono-num text-xs font-semibold text-slate-900 whitespace-nowrap">
                                  <span className="inline-flex items-center gap-1.5">
                                    <Clock className="h-3.5 w-3.5 text-[#B00000] shrink-0" />
                                    {formatTimeRange(item.startTime, item.endTime)}
                                  </span>
                                </td>
                                <td className="px-3 py-3 align-top font-mono-num text-xs font-bold text-slate-700">
                                  {isBand ? '—' : deriveShortCode(item, idx)}
                                </td>
                                <td className="px-4 py-3 align-top">
                                  <p className="font-semibold text-slate-900">{item.programName}</p>
                                  {item.notes && <p className="text-xs text-slate-500 mt-0.5">{item.notes}</p>}
                                </td>
                                <td className="px-4 py-3 align-top text-xs text-slate-700 font-medium">
                                  {isBand ? 'Highlight Band' : item.category}
                                </td>
                                <td className="px-4 py-3 align-top text-xs text-slate-600">
                                  <span className="inline-flex items-center gap-1">
                                    <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                                    {item.stage}
                                  </span>
                                </td>
                                <td className="px-5 py-3 align-top text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingId(item.id);
                                        setSelectedProgramId('');
                                        setForm({
                                          code: item.code || '',
                                          programName: item.programName,
                                          date: item.date,
                                          startTime: item.startTime,
                                          endTime: item.endTime,
                                          stage: item.stage,
                                          category: item.category,
                                          itemType: item.itemType,
                                          notes: item.notes,
                                        });
                                        window.scrollTo({ top: 0, behavior: 'smooth' });
                                      }}
                                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                                    >
                                      <Edit3 className="h-3 w-3" /> Edit
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await deleteScheduleEntry(item.id);
                                        if (editingId === item.id) resetForm();
                                        notify(`Removed "${item.programName}" from schedule.`, 'info');
                                      }}
                                      className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-xs text-rose-700 hover:bg-rose-100 cursor-pointer"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =======================================================
          SUB-TAB 2: A4 PORTRAIT SCHEDULE PRINT & PDF STUDIO
          (MATCHES REFERENCE TIMETABLE DESIGN WITH MERGED "FROM")
          ======================================================= */}
      {subTab === 'print' && (
        <div className="space-y-6">
          {/* Print Controls Toolbar (Hidden on Print) */}
          <div className={`no-print ${CARD_CLS} p-5 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  A4 Portrait Programme Schedule Studio
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Merged &ldquo;From&rdquo; time slots, dashed grid, rounded date pill, and full-width break/result highlight bands.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isExportingPdf || totalPrintItems === 0}
                  onClick={handleDownloadPdf}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#B00000] px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-800 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Download className="h-4 w-4" />
                  <span>{isExportingPdf ? 'Generating PDF...' : 'Download A4 Portrait PDF'}</span>
                </button>
                <button
                  type="button"
                  disabled={totalPrintItems === 0}
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-900 bg-white px-4 py-2.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Printer className="h-4 w-4" />
                  <span>Print A4 Portrait</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">H1 Heading — Fest Name</label>
                <input
                  type="text"
                  maxLength={120}
                  value={printFestName}
                  onChange={(e) => setPrintFestName(e.target.value)}
                  className={`w-full ${INPUT_CLS}`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">H2 — Motto / Pool &amp; Section</label>
                <input
                  type="text"
                  maxLength={180}
                  value={printMotto}
                  onChange={(e) => setPrintMotto(e.target.value)}
                  className={`w-full ${INPUT_CLS}`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Schedule Label</label>
                <input
                  type="text"
                  maxLength={80}
                  value={printSubtitleLabel}
                  onChange={(e) => setPrintSubtitleLabel(e.target.value)}
                  className={`w-full ${INPUT_CLS}`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Day Filter</label>
                <select
                  value={printDayFilter}
                  onChange={(e) => setPrintDayFilter(e.target.value)}
                  className={`w-full ${INPUT_CLS}`}
                >
                  <option value="ALL">All Days ({schedules.length} items)</option>
                  {uniqueDates.map((d, idx) => (
                    <option key={d} value={d}>
                      Day {String(idx + 1).padStart(2, '0')} — {formatDatePillStyle(d)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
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
              <p className="text-xs text-slate-500">
                Consecutive events starting at the same time merge cleanly in the &ldquo;From&rdquo; column.
              </p>
            </div>

            <PdfColumnSelector
              label="Schedule PDF Columns (click × to delete)"
              columns={SCHEDULE_COLUMNS}
              hiddenKeys={hiddenScheduleCols}
              onToggle={handleToggleScheduleCol}
              onReset={() => setHiddenScheduleCols([])}
            />
          </div>

          {/* LIVE A4 PORTRAIT PREVIEW & PRINT SHEET */}
          <div className="flex justify-center">
            <article
              aria-label="A4 Portrait Programme Schedule"
              className={`print-only-sheet ${isCrimson ? 'print-preserve-color ' : ''}w-full max-w-[794px] bg-white shadow-xl border border-slate-300 px-6 py-8 sm:px-10 sm:py-10 print:shadow-none print:border-0 print:px-4 print:py-4 font-serif`}
            >
              {groupedForPrint.length === 0 ? (
                <div className="border border-dashed border-slate-400 py-14 text-center">
                  <FileText className="mx-auto h-7 w-7 text-slate-500" />
                  <p className="mt-2 text-sm font-bold uppercase tracking-wider text-slate-700">
                    No Programmes Scheduled
                  </p>
                </div>
              ) : (
                <div className="space-y-8">
                  {/* Centered Reference Masthead (Shown Once at Top of Page in Anek Malayalam) */}
                  <header className="text-center space-y-1">
                    <h1
                      className={`font-anek-malayalam text-4xl sm:text-5xl font-extrabold uppercase tracking-wide leading-tight ${
                        isCrimson ? 'text-[#B00000]' : 'text-black'
                      }`}
                    >
                      {printFestName.trim() || settings.festName}
                    </h1>
                    {(printMotto.trim() || settings.tagline) && (
                      <h2
                        className={`font-anek-malayalam text-xs sm:text-sm font-semibold uppercase tracking-widest leading-snug max-w-2xl mx-auto ${
                          isCrimson ? 'text-[#B00000]' : 'text-black'
                        }`}
                      >
                        {printMotto.trim() || settings.tagline}
                      </h2>
                    )}
                    {printSubtitleLabel.trim() && (
                      <p
                        className={`font-anek-malayalam text-lg sm:text-xl font-bold uppercase tracking-wide leading-snug pt-1 ${
                          isCrimson ? 'text-[#B00000]' : 'text-black'
                        }`}
                      >
                        {printSubtitleLabel.trim()}
                      </p>
                    )}
                  </header>

                  {groupedForPrint.map(([dateKey, items]) => {
                    const blocks = buildTimetableBlocks(items);
                    const accentText = isCrimson ? 'text-[#B00000]' : 'text-black';
                    const accentBorder = isCrimson ? 'border-[#B00000]' : 'border-black';
                    const dashedBorder = isCrimson ? 'border-[#C84B4B]' : 'border-neutral-600';
                    const headerBg = isCrimson ? 'bg-[#B00000]' : 'bg-black';
                    const bandBg = isCrimson ? 'bg-[#FCE8E8]' : 'bg-neutral-200';

                    return (
                      <section key={dateKey} className="space-y-4">
                        {/* Centered Rounded Capsule Date Pill */}
                        <div className="flex justify-center">
                          <span
                            className={`inline-block rounded-full border ${accentBorder} px-7 py-1 text-sm sm:text-base font-medium ${accentText}`}
                          >
                            {formatDatePillStyle(dateKey)}
                          </span>
                        </div>

                        {/* Reference 5-Column Timetable with Merged "From" Cells & Dashed Grid */}
                        <div className="overflow-x-auto">
                          <table
                            className={`w-full border-collapse border-2 ${accentBorder} text-xs sm:text-[13px] text-neutral-900`}
                          >
                            <thead>
                              <tr className={`${headerBg} text-white font-bold`}>
                                {previewScheduleCols.map((col) => (
                                  <th
                                    key={col.key}
                                    style={{ width: `${col.percent}%` }}
                                    className={`py-2.5 ${col.key === 'name' || col.key === 'category' ? 'px-3' : col.key === 'code' ? 'px-2' : 'px-2.5'} text-center`}
                                  >
                                    {col.label}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {(() => {
                                const timeCols = previewScheduleCols.filter(
                                  (c) => c.key === 'from' || c.key === 'to'
                                );
                                const bannerCols = previewScheduleCols.filter(
                                  (c) => c.key !== 'from' && c.key !== 'to'
                                );

                                return blocks.map((block, bIdx) => {
                                  if (block.kind === 'highlight') {
                                    const entry = block.items[0].entry;
                                    return (
                                      <tr
                                        key={`band-${entry.id}`}
                                        className={`print-break-inside-avoid ${bandBg} border-y-2 ${accentBorder}`}
                                      >
                                        {timeCols.map((tc, tIdx) => {
                                          const showRight =
                                            tIdx < timeCols.length - 1 || bannerCols.length > 0;
                                          return (
                                            <td
                                              key={tc.key}
                                              className={`py-2 px-2.5 text-center whitespace-nowrap ${
                                                showRight ? `border-r border-dashed ${dashedBorder}` : ''
                                              }`}
                                            >
                                              {tc.key === 'from'
                                                ? formatTime12h(entry.startTime)
                                                : entry.endTime
                                                  ? formatTime12h(entry.endTime)
                                                  : '—'}
                                            </td>
                                          );
                                        })}
                                        {bannerCols.length > 0 && (
                                          <td
                                            colSpan={bannerCols.length}
                                            className="py-2 px-3 text-center font-medium uppercase tracking-wide text-neutral-950"
                                          >
                                            {entry.programName}
                                          </td>
                                        )}
                                      </tr>
                                    );
                                  }

                                  return block.items.map(({ entry, displayCode }, rIdx) => {
                                    const isLastInBlock = rIdx === block.items.length - 1;
                                    const nextIsBand =
                                      isLastInBlock && blocks[bIdx + 1]?.kind === 'highlight';
                                    return (
                                      <tr
                                        key={entry.id}
                                        className="print-break-inside-avoid bg-white"
                                      >
                                        {previewScheduleCols.map((col, cIdx) => {
                                          if (col.key === 'from') {
                                            if (rIdx !== 0) return null;
                                            return (
                                              <td
                                                key={col.key}
                                                rowSpan={block.items.length}
                                                className={`py-2 px-2.5 text-center align-middle whitespace-nowrap ${
                                                  cIdx < previewScheduleCols.length - 1
                                                    ? `border-r border-dashed ${dashedBorder}`
                                                    : ''
                                                } ${
                                                  nextIsBand ? '' : `border-b border-dashed ${dashedBorder}`
                                                }`}
                                              >
                                                {formatTime12h(block.startTime)}
                                              </td>
                                            );
                                          }

                                          const rightBorder =
                                            cIdx < previewScheduleCols.length - 1
                                              ? `border-r border-dashed ${dashedBorder}`
                                              : '';
                                          const bottomBorder = nextIsBand
                                            ? ''
                                            : `border-b border-dashed ${dashedBorder}`;

                                          if (col.key === 'to') {
                                            return (
                                              <td
                                                key={col.key}
                                                className={`py-2 px-2.5 text-center align-middle whitespace-nowrap ${rightBorder} ${bottomBorder}`}
                                              >
                                                {entry.endTime ? formatTime12h(entry.endTime) : '—'}
                                              </td>
                                            );
                                          }
                                          if (col.key === 'code') {
                                            return (
                                              <td
                                                key={col.key}
                                                className={`py-2 px-2 text-center align-middle whitespace-nowrap ${rightBorder} ${bottomBorder}`}
                                              >
                                                {displayCode}
                                              </td>
                                            );
                                          }
                                          if (col.key === 'name') {
                                            return (
                                              <td
                                                key={col.key}
                                                className={`py-2 px-3 text-left align-middle uppercase ${rightBorder} ${bottomBorder}`}
                                              >
                                                {entry.programName}
                                              </td>
                                            );
                                          }
                                          return (
                                            <td
                                              key={col.key}
                                              className={`py-2 px-3 text-left align-middle uppercase ${rightBorder} ${bottomBorder}`}
                                            >
                                              {entry.category}
                                            </td>
                                          );
                                        })}
                                      </tr>
                                    );
                                  });
                                });
                              })()}
                            </tbody>
                          </table>
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}
            </article>
          </div>
        </div>
      )}
    </div>
  );
}
