import { motion } from 'motion/react';
import { Columns3, Plus, RotateCcw, X } from 'lucide-react';

export interface PdfColumnDef<K extends string> {
  key: K;
  label: string;
  weight: number;
}

export interface ComputedPdfCol<K extends string> {
  key: K;
  label: string;
  x: number;
  width: number;
  percent: number;
}

/**
 * Computes proportionally rescaled X positions, mm widths, and CSS percentages
 * for the visible columns so both jsPDF exports and HTML preview tables cleanly
 * fill 100% of the available table width when columns are deleted.
 */
export function computePdfColumns<K extends string>(
  defs: readonly PdfColumnDef<K>[],
  hiddenKeys: readonly K[],
  startX: number,
  totalW: number
): ComputedPdfCol<K>[] {
  const hiddenSet = new Set<string>(hiddenKeys);
  const filtered = defs.filter((d) => !hiddenSet.has(d.key));
  const visible = filtered.length > 0 ? filtered : [defs[0]];
  const weightSum = visible.reduce((sum, d) => sum + d.weight, 0) || 1;

  let cursorX = startX;
  return visible.map((d, idx) => {
    const isLast = idx === visible.length - 1;
    const width = isLast ? startX + totalW - cursorX : (totalW * d.weight) / weightSum;
    const percent = (d.weight / weightSum) * 100;
    const col: ComputedPdfCol<K> = {
      key: d.key,
      label: d.label,
      x: cursorX,
      width,
      percent,
    };
    cursorX += width;
    return col;
  });
}

export function toggleHiddenPdfColumn<K extends string>(
  prevHidden: K[],
  key: K,
  totalCount: number
): { next: K[]; blocked: boolean } {
  if (prevHidden.includes(key)) {
    return { next: prevHidden.filter((k) => k !== key), blocked: false };
  }
  const remainingCount = totalCount - prevHidden.length;
  if (remainingCount <= 1) {
    return { next: prevHidden, blocked: true };
  }
  return { next: [...prevHidden, key], blocked: false };
}

interface PdfColumnSelectorProps<K extends string> {
  label?: string;
  columns: readonly PdfColumnDef<K>[];
  hiddenKeys: readonly K[];
  onToggle: (key: K) => void;
  onReset: () => void;
  className?: string;
}

export function PdfColumnSelector<K extends string>({
  label = 'PDF Columns (click × to delete)',
  columns,
  hiddenKeys,
  onToggle,
  onReset,
  className = '',
}: PdfColumnSelectorProps<K>) {
  const hiddenSet = new Set<string>(hiddenKeys);
  const visibleCount = columns.filter((c) => !hiddenSet.has(c.key)).length;
  const hasHidden = hiddenKeys.length > 0;

  return (
    <div
      className={`rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2.5 space-y-2 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
          <Columns3 className="h-3.5 w-3.5 text-slate-500 shrink-0" />
          <span>{label}</span>
          <span className="font-mono-num text-[10px] font-normal text-slate-500">
            ({visibleCount}/{columns.length} shown)
          </span>
        </div>
        {hasHidden && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D] hover:text-[#166534] transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Restore all</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {columns.map((col) => {
          const isHidden = hiddenSet.has(col.key);
          const isOnlyRemaining = !isHidden && visibleCount <= 1;

          return (
            <motion.button
              key={col.key}
              type="button"
              disabled={isOnlyRemaining}
              whileHover={isOnlyRemaining ? undefined : { scale: 1.03 }}
              whileTap={isOnlyRemaining ? undefined : { scale: 0.95 }}
              transition={{ duration: 0.12 }}
              onClick={() => onToggle(col.key)}
              title={
                isHidden
                  ? `Restore "${col.label}" column`
                  : isOnlyRemaining
                    ? 'At least one column must remain visible'
                    : `Delete "${col.label}" column from PDF`
              }
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                isHidden
                  ? 'border-dashed border-slate-300 bg-slate-100/70 text-slate-400 line-through hover:border-emerald-400 hover:bg-emerald-50 hover:text-[#15803D] hover:no-underline cursor-pointer'
                  : isOnlyRemaining
                    ? 'border-slate-300 bg-white text-slate-500 opacity-70 cursor-not-allowed'
                    : 'border-slate-300 bg-white text-slate-800 hover:border-rose-300 hover:bg-rose-50 hover:text-[#B00000] cursor-pointer'
              }`}
            >
              <span>{col.label}</span>
              {isHidden ? (
                <Plus className="h-3 w-3 shrink-0" />
              ) : (
                <X className="h-3 w-3 shrink-0 opacity-60" />
              )}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
