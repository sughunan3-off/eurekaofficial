import type { jsPDF } from 'jspdf';

interface MastheadOptions {
  h1: string;
  h2?: string;
  label?: string;
  pageW: number;
  contentW: number;
  startY?: number;
  colorHex: string;
  primaryRGB: [number, number, number];
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidthPx: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidthPx) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

/**
 * Ensures Anek Malayalam is loaded in the browser before rendering high-DPI masthead text.
 */
async function ensureAnekMalayalamLoaded(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await Promise.all([
      document.fonts.load('600 32px "Anek Malayalam"'),
      document.fonts.load('700 44px "Anek Malayalam"'),
      document.fonts.load('800 72px "Anek Malayalam"'),
    ]);
    await document.fonts.ready;
  } catch {
    // Continue gracefully even if font loading API rejects
  }
}

/**
 * Draws the centered H1 (Fest Name), H2 (Motto), and Document Label ONCE at the top of Page 1
 * in crisp 300+ DPI Anek Malayalam typography (supporting both English and Malayalam Unicode).
 * Returns the next Y coordinate in millimeters.
 */
export async function drawAnekMalayalamMasthead(
  doc: jsPDF,
  opts: MastheadOptions
): Promise<number> {
  const { h1, h2 = '', label = '', pageW, contentW, startY = 12, colorHex, primaryRGB } = opts;
  const h1Text = h1.trim();
  const h2Text = h2.trim();
  const labelText = label.trim();

  await ensureAnekMalayalamLoaded();

  // Render at ~305 DPI (12 px per mm) for razor-sharp print clarity in jsPDF
  const pxPerMm = 12;
  const canvasW = Math.round(contentW * pxPerMm);
  const padX = Math.round(4 * pxPerMm);
  const maxTextW = canvasW - padX * 2;

  try {
    const measureCanvas = document.createElement('canvas');
    const mctx = measureCanvas.getContext('2d');
    if (!mctx) throw new Error('Canvas 2D unavailable');

    const fontStack = '"Anek Malayalam", "Plus Jakarta Sans", sans-serif';

    const blocks: {
      lines: string[];
      font: string;
      fontSizePx: number;
      lineHeightPx: number;
      gapAfterPx: number;
    }[] = [];

    if (h1Text) {
      const fontSizePx = Math.round(10.2 * pxPerMm); // ~29pt extra-bold display H1
      const font = `800 ${fontSizePx}px ${fontStack}`;
      mctx.font = font;
      blocks.push({
        lines: wrapCanvasLines(mctx, h1Text.toUpperCase(), maxTextW),
        font,
        fontSizePx,
        lineHeightPx: Math.round(fontSizePx * 1.12),
        gapAfterPx: Math.round(1.4 * pxPerMm),
      });
    }

    if (h2Text) {
      const fontSizePx = Math.round(3.2 * pxPerMm); // ~9pt refined small H2 motto
      const font = `600 ${fontSizePx}px ${fontStack}`;
      mctx.font = font;
      blocks.push({
        lines: wrapCanvasLines(mctx, h2Text.toUpperCase(), maxTextW - Math.round(10 * pxPerMm)),
        font,
        fontSizePx,
        lineHeightPx: Math.round(fontSizePx * 1.28),
        gapAfterPx: Math.round(2.0 * pxPerMm),
      });
    }

    if (labelText) {
      const fontSizePx = Math.round(5.0 * pxPerMm); // ~14pt bold document label
      const font = `700 ${fontSizePx}px ${fontStack}`;
      mctx.font = font;
      blocks.push({
        lines: wrapCanvasLines(mctx, labelText.toUpperCase(), maxTextW),
        font,
        fontSizePx,
        lineHeightPx: Math.round(fontSizePx * 1.18),
        gapAfterPx: Math.round(1.0 * pxPerMm),
      });
    }

    if (blocks.length === 0) return startY;

    const topPadPx = Math.round(1.2 * pxPerMm);
    const bottomPadPx = Math.round(1.6 * pxPerMm);
    let totalH = topPadPx + bottomPadPx;
    blocks.forEach((b, idx) => {
      totalH += b.lines.length * b.lineHeightPx;
      if (idx < blocks.length - 1) totalH += b.gapAfterPx;
    });

    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = totalH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable');

    ctx.clearRect(0, 0, canvasW, totalH);
    ctx.fillStyle = colorHex;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    let cy = topPadPx;
    blocks.forEach((b, bIdx) => {
      ctx.font = b.font;
      b.lines.forEach((ln) => {
        ctx.fillText(ln, canvasW / 2, cy + b.lineHeightPx / 2);
        cy += b.lineHeightPx;
      });
      if (bIdx < blocks.length - 1) cy += b.gapAfterPx;
    });

    const dataUrl = canvas.toDataURL('image/png');
    const heightMm = totalH / pxPerMm;
    const xMm = (pageW - contentW) / 2;
    doc.addImage(dataUrl, 'PNG', xMm, startY, contentW, heightMm, undefined, 'FAST');
    return startY + heightMm + 3.2;
  } catch {
    // Graceful vector fallback if canvas is unavailable
    let curY = startY + 6;
    doc.setTextColor(...primaryRGB);
    if (h1Text) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(29);
      const lines = doc.splitTextToSize(h1Text.toUpperCase(), contentW - 8) as string[];
      lines.forEach((ln) => {
        doc.text(ln, pageW / 2, curY, { align: 'center' });
        curY += 10.2;
      });
    }
    if (h2Text) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      const lines = doc.splitTextToSize(h2Text.toUpperCase(), contentW - 18) as string[];
      lines.forEach((ln) => {
        doc.text(ln, pageW / 2, curY, { align: 'center' });
        curY += 4.2;
      });
    }
    if (labelText) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.text(labelText.toUpperCase(), pageW / 2, curY + 1, { align: 'center' });
      curY += 6.5;
    }
    return curY + 1;
  }
}
