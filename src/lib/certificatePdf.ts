import { jsPDF } from 'jspdf';

export interface CertificateData {
  festName: string;
  festMotto: string;
  festLogoUrl?: string;
  festDates: string;
  festVenue: string;
  certTitle?: string;
  certOrganizer?: string;
  sealText?: string;
  signatureLabel?: string;
  candidateName: string;
  chestNumber: string;
  teamName: string;
  section: string;
  programName: string;
  category: string;
  position: number | null;
  grade: string;
  points: number;
  dateLabel?: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function loadImageForCanvas(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const trimmed = url.trim();
    if (!trimmed) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 3500);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img.naturalWidth > 0 ? img : null);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = trimmed;
  });
}

function drawDefaultFestEmblem(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number
) {
  const s = size / 32;
  ctx.save();

  // Top red rounded block
  ctx.fillStyle = '#DC2626';
  drawRoundedRect(ctx, x + 4 * s, y + 3 * s, 16 * s, 8 * s, 4 * s);
  ctx.fill();

  // Middle-left golden yellow block
  ctx.fillStyle = '#EAB308';
  drawRoundedRect(ctx, x + 4 * s, y + 13 * s, 10 * s, 8 * s, 1.8 * s);
  ctx.fill();

  // Middle-right cobalt blue block
  ctx.fillStyle = '#2563EB';
  drawRoundedRect(ctx, x + 16 * s, y + 13 * s, 12 * s, 8 * s, 2.2 * s);
  ctx.fill();

  // Bottom-left deep blue block
  ctx.fillStyle = '#1D4ED8';
  drawRoundedRect(ctx, x + 4 * s, y + 23 * s, 7 * s, 6 * s, 2.2 * s);
  ctx.fill();

  // Bottom-right crimson block
  ctx.fillStyle = '#DC2626';
  drawRoundedRect(ctx, x + 13 * s, y + 23 * s, 15 * s, 6 * s, 2.5 * s);
  ctx.fill();

  ctx.restore();
}

/**
 * Draws the subtle organic hand-drawn fingerprint/contour pattern across the warm cream parchment,
 * matching the warm editorial reference aesthetic.
 */
function drawOrganicContourPattern(ctx: CanvasRenderingContext2D, W: number, H: number) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const centers: { cx: number; cy: number; maxRings: number; color: string; angle: number; stretchX: number }[] = [
    { cx: 520, cy: 360, maxRings: 11, color: 'rgba(181, 198, 146, 0.34)', angle: -0.22, stretchX: 1.35 },
    { cx: 1480, cy: 260, maxRings: 12, color: 'rgba(222, 174, 120, 0.30)', angle: 0.18, stretchX: 1.55 },
    { cx: 2440, cy: 420, maxRings: 11, color: 'rgba(176, 196, 148, 0.32)', angle: -0.35, stretchX: 1.25 },
    { cx: 360, cy: 1120, maxRings: 10, color: 'rgba(226, 178, 118, 0.30)', angle: 0.42, stretchX: 1.3 },
    { cx: 1320, cy: 1080, maxRings: 13, color: 'rgba(186, 200, 152, 0.28)', angle: -0.15, stretchX: 1.6 },
    { cx: 2380, cy: 1180, maxRings: 11, color: 'rgba(224, 172, 114, 0.30)', angle: 0.26, stretchX: 1.4 },
    { cx: 740, cy: 1780, maxRings: 10, color: 'rgba(178, 198, 146, 0.32)', angle: -0.28, stretchX: 1.5 },
    { cx: 1860, cy: 1760, maxRings: 11, color: 'rgba(225, 176, 120, 0.30)', angle: 0.2, stretchX: 1.45 },
  ];

  for (const c of centers) {
    ctx.save();
    ctx.translate(c.cx, c.cy);
    ctx.rotate(c.angle);
    ctx.strokeStyle = c.color;
    ctx.lineWidth = 4.5;

    for (let r = 1; r <= c.maxRings; r += 1) {
      const baseR = r * 44;
      ctx.beginPath();
      const steps = 64;
      for (let i = 0; i <= steps; i += 1) {
        const theta = (i / steps) * Math.PI * 2;
        const wobble =
          Math.sin(theta * 3 + r * 0.6) * 14 +
          Math.cos(theta * 5 - r * 0.4) * 7;
        const px = Math.cos(theta) * (baseR + wobble) * c.stretchX;
        const py = Math.sin(theta) * (baseR + wobble);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Draws the colorful illustrated folk-art border (diamond mosaic ribbon + illustrated botanical corners)
 * framing the entire certificate cleanly without encroaching on content.
 */
function drawIllustratedBorder(ctx: CanvasRenderingContext2D, W: number, H: number) {
  ctx.save();

  const outerPad = 48;
  const bandThick = 34;
  const innerPad = outerPad + bandThick + 16;

  // Crisp outer terracotta border frame
  ctx.strokeStyle = '#B83324';
  ctx.lineWidth = 5;
  ctx.strokeRect(outerPad, outerPad, W - outerPad * 2, H - outerPad * 2);

  // Solid deep crimson backing strip for the mosaic ribbon
  const topY = outerPad + 4;
  const botY = H - outerPad - bandThick - 4;
  const leftX = outerPad + 4;
  const rightX = W - outerPad - bandThick - 4;

  // Draw mosaic diamond tiles along Top & Bottom edges
  const tileSize = bandThick;
  const tileColors = ['#C83228', '#F2B705', '#1E8E6A', '#2455B8', '#E05A2B'];

  const drawHorizontalMosaic = (yPos: number) => {
    const startX = outerPad + bandThick + 8;
    const endX = W - outerPad - bandThick - 8;
    const count = Math.floor((endX - startX) / tileSize);
    const actualTileW = (endX - startX) / Math.max(1, count);

    for (let i = 0; i < count; i += 1) {
      const tx = startX + i * actualTileW;
      // Alternating tile backdrop
      ctx.fillStyle = i % 2 === 0 ? '#C83228' : '#1E3A5F';
      ctx.fillRect(tx, yPos, actualTileW + 0.5, tileSize);

      // Centered colorful diamond inside each tile
      const cx = tx + actualTileW / 2;
      const cy = yPos + tileSize / 2;
      ctx.fillStyle = i % 2 === 0 ? '#F4C430' : '#FFF8E7';
      ctx.beginPath();
      ctx.moveTo(cx, yPos + 4);
      ctx.lineTo(tx + actualTileW - 4, cy);
      ctx.lineTo(cx, yPos + tileSize - 4);
      ctx.lineTo(tx + 4, cy);
      ctx.closePath();
      ctx.fill();

      // Tiny inner dot accent
      ctx.fillStyle = tileColors[i % tileColors.length];
      ctx.beginPath();
      ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const drawVerticalMosaic = (xPos: number) => {
    const startY = outerPad + bandThick + 8;
    const endY = H - outerPad - bandThick - 8;
    const count = Math.floor((endY - startY) / tileSize);
    const actualTileH = (endY - startY) / Math.max(1, count);

    for (let i = 0; i < count; i += 1) {
      const ty = startY + i * actualTileH;
      ctx.fillStyle = i % 2 === 0 ? '#C83228' : '#1E3A5F';
      ctx.fillRect(xPos, ty, tileSize, actualTileH + 0.5);

      const cx = xPos + tileSize / 2;
      const cy = ty + actualTileH / 2;
      ctx.fillStyle = i % 2 === 0 ? '#F4C430' : '#FFF8E7';
      ctx.beginPath();
      ctx.moveTo(cx, ty + 4);
      ctx.lineTo(xPos + tileSize - 4, cy);
      ctx.lineTo(cx, ty + actualTileH - 4);
      ctx.lineTo(xPos + 4, cy);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = tileColors[(i + 2) % tileColors.length];
      ctx.beginPath();
      ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  drawHorizontalMosaic(topY);
  drawHorizontalMosaic(botY);
  drawVerticalMosaic(leftX);
  drawVerticalMosaic(rightX);

  // Inner double decorative frame lines
  ctx.strokeStyle = '#C83228';
  ctx.lineWidth = 3.5;
  ctx.strokeRect(innerPad, innerPad, W - innerPad * 2, H - innerPad * 2);

  ctx.strokeStyle = '#D99B26';
  ctx.lineWidth = 2;
  ctx.strokeRect(innerPad + 10, innerPad + 10, W - (innerPad + 10) * 2, H - (innerPad + 10) * 2);

  // Illustrated Floral / Geometric Corner Medallions & Botanical Vines in all 4 corners
  const corners: { cx: number; cy: number; flipX: number; flipY: number }[] = [
    { cx: outerPad + bandThick / 2 + 4, cy: outerPad + bandThick / 2 + 4, flipX: 1, flipY: 1 },
    { cx: W - outerPad - bandThick / 2 - 4, cy: outerPad + bandThick / 2 + 4, flipX: -1, flipY: 1 },
    { cx: outerPad + bandThick / 2 + 4, cy: H - outerPad - bandThick / 2 - 4, flipX: 1, flipY: -1 },
    { cx: W - outerPad - bandThick / 2 - 4, cy: H - outerPad - bandThick / 2 - 4, flipX: -1, flipY: -1 },
  ];

  for (const corner of corners) {
    ctx.save();
    // Square corner medallion block
    ctx.fillStyle = '#F2B705';
    ctx.fillRect(corner.cx - bandThick / 2 - 4, corner.cy - bandThick / 2 - 4, bandThick + 8, bandThick + 8);
    ctx.strokeStyle = '#B83324';
    ctx.lineWidth = 3;
    ctx.strokeRect(corner.cx - bandThick / 2 - 4, corner.cy - bandThick / 2 - 4, bandThick + 8, bandThick + 8);

    // 8-petal folk flower inside corner block
    for (let p = 0; p < 8; p += 1) {
      const a = (p * Math.PI) / 4;
      ctx.fillStyle = p % 2 === 0 ? '#C83228' : '#1E8E6A';
      ctx.beginPath();
      ctx.ellipse(
        corner.cx + Math.cos(a) * 9,
        corner.cy + Math.sin(a) * 9,
        6,
        3.2,
        a,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.fillStyle = '#FFF8E7';
    ctx.beginPath();
    ctx.arc(corner.cx, corner.cy, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Illustrated inner corner botanical bracket flourish
    const bx = corner.flipX === 1 ? innerPad + 10 : W - innerPad - 10;
    const by = corner.flipY === 1 ? innerPad + 10 : H - innerPad - 10;
    ctx.translate(bx, by);
    ctx.scale(corner.flipX, corner.flipY);

    // Curved vine stems
    ctx.strokeStyle = '#1E8E6A';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(8, 128);
    ctx.quadraticCurveTo(10, 26, 26, 26);
    ctx.quadraticCurveTo(26, 10, 128, 8);
    ctx.stroke();

    // Decorative illustrated leaves along the vine
    const leaves: [number, number, number, string][] = [
      [26, 78, -0.5, '#1E8E6A'],
      [78, 26, -1.1, '#1E8E6A'],
      [42, 42, -0.78, '#C83228'],
      [18, 108, -0.3, '#E09F1F'],
      [108, 18, -1.3, '#E09F1F'],
    ];
    for (const [lx, ly, rot, col] of leaves) {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(0, 0, 13, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Small decorative flower bud at inner vertex
    ctx.fillStyle = '#C83228';
    ctx.beginPath();
    ctx.arc(24, 24, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F4C430';
    ctx.beginPath();
    ctx.arc(24, 24, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  ctx.restore();
}

/**
 * Draws the iconic crimson-and-gold diamond motif ribbon right next to the fest motto,
 * matching the reference certificate layout.
 */
function drawDiamondMotifRibbon(ctx: CanvasRenderingContext2D, x: number, y: number, length: number) {
  ctx.save();
  const h = 24;
  const step = 28;
  const count = Math.max(4, Math.floor(length / step));

  // Leading golden diamond
  ctx.fillStyle = '#F2B705';
  ctx.beginPath();
  ctx.moveTo(x + 11, y - h / 2);
  ctx.lineTo(x + 22, y);
  ctx.lineTo(x + 11, y + h / 2);
  ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();

  const ribbonStart = x + 30;
  const ribbonW = count * step;

  // Crimson ribbon backing with swallowtail right end
  ctx.fillStyle = '#C82820';
  ctx.beginPath();
  ctx.moveTo(ribbonStart, y - h / 2);
  ctx.lineTo(ribbonStart + ribbonW + 14, y - h / 2);
  ctx.lineTo(ribbonStart + ribbonW, y);
  ctx.lineTo(ribbonStart + ribbonW + 14, y + h / 2);
  ctx.lineTo(ribbonStart, y + h / 2);
  ctx.closePath();
  ctx.fill();

  // Alternating cream and golden-yellow diamonds
  for (let i = 0; i < count; i += 1) {
    const cx = ribbonStart + i * step + step / 2;
    ctx.fillStyle = i % 2 === 0 ? '#FFF7DF' : '#F6C324';
    ctx.beginPath();
    ctx.moveTo(cx, y - h / 2 + 2);
    ctx.lineTo(cx + step / 2 - 2, y);
    ctx.lineTo(cx, y + h / 2 - 2);
    ctx.lineTo(cx - step / 2 + 2, y);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Draws a hand-crafted terracotta artistic spiral-crest emblem in the top-right,
 * echoing the artistic stamp motif in the reference certificate.
 */
function drawTerracottaArtCrest(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  ctx.save();
  ctx.translate(cx, cy);

  // Outer folk-art sunburst petals in warm terracotta red
  const petals = 16;
  for (let i = 0; i < petals; i += 1) {
    const angle = (i / petals) * Math.PI * 2;
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = i % 2 === 0 ? '#C63B27' : '#E08E26';
    ctx.beginPath();
    ctx.ellipse(0, -82, 11, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Concentric organic spiral brush ring
  ctx.fillStyle = '#C63B27';
  ctx.beginPath();
  ctx.arc(0, 0, 62, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#FDF2D2';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let t = 0; t < 3.4 * Math.PI; t += 0.12) {
    const r = 4.6 * t;
    const sx = Math.cos(t) * r;
    const sy = Math.sin(t) * r;
    if (t === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws the classic circular double-ring institutional stamp seal centered at the bottom,
 * matching the reference certificate's circular stamp aesthetic.
 */
function drawCircularInstitutionalSeal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  festName: string,
  sealText?: string,
  certTitle?: string
) {
  ctx.save();
  const outerR = 114;
  const innerR = 76;

  // Crisp double outer rings
  ctx.strokeStyle = '#18181B';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR - 8, 0, Math.PI * 2);
  ctx.stroke();

  // Inner circle ring
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.stroke();

  // Curved top & bottom circular text
  const drawArcText = (text: string, radius: number, startAngle: number, endAngle: number, flipBottom: boolean) => {
    const chars = text.split('');
    if (chars.length === 0) return;
    const step = (endAngle - startAngle) / Math.max(1, chars.length - 1);
    ctx.save();
    ctx.fillStyle = '#18181B';
    ctx.font = '700 18px "Lora", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    chars.forEach((ch, idx) => {
      const a = startAngle + idx * step;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
      ctx.rotate(flipBottom ? a - Math.PI / 2 : a + Math.PI / 2);
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    });
    ctx.restore();
  };

  const upperSource = (sealText?.trim() || festName.trim() || 'OFFICIAL FESTIVAL SEAL').toUpperCase();
  const upperLabel = upperSource.slice(0, 26);
  const lowerLabel = (certTitle?.trim() || 'CERTIFICATE OF MERIT').toUpperCase().slice(0, 24);
  drawArcText(upperLabel, (outerR + innerR) / 2 - 2, -Math.PI * 0.86, -Math.PI * 0.14, false);
  drawArcText(lowerLabel, (outerR + innerR) / 2 - 1, Math.PI * 0.82, Math.PI * 0.18, true);

  // Side stars inside ring
  ctx.fillStyle = '#18181B';
  ctx.font = '700 18px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★', cx - (outerR + innerR) / 2 + 2, cy);
  ctx.fillText('★', cx + (outerR + innerR) / 2 - 2, cy);

  // Center stacked short title & year
  const shortWord = (sealText?.trim().split(/\s+/)[0] || festName.trim().split(/\s+/)[0] || 'FEST')
    .toUpperCase()
    .slice(0, 10);
  const yearMatch = (sealText || festName).match(/20\d{2}/) || festName.match(/20\d{2}/);
  const yearLabel = yearMatch ? yearMatch[0] : '2026';

  ctx.fillStyle = '#18181B';
  ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('OFFICIAL', cx, cy - 30);
  ctx.font = '800 30px "Playfair Display", Georgia, serif';
  ctx.fillText(shortWord, cx, cy, innerR * 1.75);
  ctx.font = '700 22px "Playfair Display", Georgia, serif';
  ctx.fillText(yearLabel, cx, cy + 30);

  ctx.restore();
}

/**
 * Draws a clean blank horizontal signature line with the signatory title printed below
 * (no pre-drawn signature graphic so the certificate can be signed/stamped physically).
 */
function drawSignatureLabelBlock(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  lineY: number,
  label: string
) {
  ctx.save();
  const halfW = 240;

  // Crisp horizontal signature line
  ctx.strokeStyle = '#1F2937';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(centerX - halfW, lineY);
  ctx.lineTo(centerX + halfW, lineY);
  ctx.stroke();

  // Signatory title centered neatly beneath the blank line
  ctx.fillStyle = '#18181B';
  ctx.font = '700 36px "Lora", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(label, centerX, lineY + 48, halfW * 2.1);

  ctx.restore();
}

/**
 * Draws an editorial dotted blank line with the filled value centered cleanly directly above the dots,
 * matching the reference certificate's fill-in-the-blank prose typography.
 */
function drawDottedField(
  ctx: CanvasRenderingContext2D,
  x: number,
  baselineY: number,
  width: number,
  value: string,
  valueFont: string
) {
  ctx.save();

  // Dotted baseline
  ctx.strokeStyle = '#1F2937';
  ctx.lineWidth = 3;
  ctx.setLineDash([4, 9]);
  ctx.beginPath();
  ctx.moveTo(x + 4, baselineY + 4);
  ctx.lineTo(x + width - 4, baselineY + 4);
  ctx.stroke();
  ctx.setLineDash([]);

  // Filled text centered cleanly above dotted baseline
  ctx.font = valueFont;
  ctx.fillStyle = '#111827';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(value, x + width / 2, baselineY - 8, width - 20);

  ctx.restore();
}

function formatOrdinalRank(position: number | null): string {
  if (position === 1) return '1st Place';
  if (position === 2) return '2nd Place';
  if (position === 3) return '3rd Place';
  if (position && position > 3) return `${position}th Place`;
  return 'Merit Position';
}

function sanitizeFileSegment(raw: string): string {
  return (
    raw
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 36) || 'Certificate'
  );
}

/**
 * Generates and downloads a vibrant, warm-parchment editorial Certificate of Merit PDF
 * modeled after the user's attached reference certificate with a colorful illustrated border.
 */
export async function downloadProgrammeCertificatePdf(data: CertificateData): Promise<void> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await Promise.all([
        document.fonts.load('700 44px "Anek Malayalam"'),
        document.fonts.load('800 72px "Anek Malayalam"'),
        document.fonts.load('700 120px "Playfair Display"'),
        document.fonts.load('400 48px "Lora"'),
        document.fonts.load('700 54px "Lora"'),
      ]);
      await document.fonts.ready;
    } catch {
      // Proceed gracefully even if Font Loading API rejects
    }
  }

  const W = 2970; // A4 Landscape 297mm @ 10 px/mm
  const H = 2100; // A4 Landscape 210mm @ 10 px/mm
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to initialize certificate renderer.');
  }

  const leftMargin = 220;
  const rightMargin = W - 220;
  const contentW = rightMargin - leftMargin;

  // 1. Warm Cream Parchment Base + Hand-Drawn Organic Topographic Contour Lines
  ctx.fillStyle = '#FDF2D4';
  ctx.fillRect(0, 0, W, H);
  drawOrganicContourPattern(ctx, W, H);

  // 2. Colorful Illustrated Folk-Art Border (Mosaic Diamond Ribbon + Botanical Corners)
  drawIllustratedBorder(ctx, W, H);

  // 3. TOP HEADER: Left-Aligned Fest Logo, Fest Name, Motto + Diamond Ribbon; Right Artistic Crest
  const loadedLogo = data.festLogoUrl ? await loadImageForCanvas(data.festLogoUrl) : null;
  const logoY = 188;
  const logoH = 128;

  if (loadedLogo) {
    try {
      const aspect = loadedLogo.naturalWidth / Math.max(1, loadedLogo.naturalHeight);
      const drawW = Math.min(260, Math.round(logoH * aspect));
      ctx.drawImage(loadedLogo, leftMargin, logoY, drawW, logoH);
    } catch {
      drawDefaultFestEmblem(ctx, leftMargin, logoY, logoH);
    }
  } else {
    drawDefaultFestEmblem(ctx, leftMargin, logoY, logoH);
  }

  // Right-side terracotta artistic crest (matching reference visual balance)
  drawTerracottaArtCrest(ctx, rightMargin - 210, 345);

  const anekStack = '"Anek Malayalam", "Playfair Display", Georgia, serif';
  const serifDisplay = '"Playfair Display", Georgia, "Times New Roman", serif';
  const serifBody = '"Lora", Georgia, "Times New Roman", serif';

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Fest Name stacked cleanly right below the top-left logo
  const festNameText = (data.festName || 'FESTIVAL 2026').trim().toUpperCase();
  ctx.font = `800 66px ${anekStack}`;
  ctx.fillStyle = '#141414';
  const festLines = wrapText(ctx, festNameText, contentW - 460);
  let headerY = logoY + logoH + 66;
  for (const line of festLines.slice(0, 2)) {
    ctx.fillText(line, leftMargin, headerY);
    headerY += 72;
  }

  // Fest Motto directly beneath Fest Name + Iconic Red/Gold Diamond Motif Ribbon
  const mottoText = (data.festMotto || 'ANNUAL SCIENCE & ARTS FESTIVAL').trim().toUpperCase();
  ctx.font = `600 28px ${anekStack}`;
  ctx.fillStyle = '#27272A';
  const mottoLines = wrapText(ctx, mottoText, contentW - 760);
  const firstMottoLine = mottoLines[0] || mottoText;
  const mottoY = headerY - 14;
  ctx.fillText(firstMottoLine, leftMargin, mottoY);
  const mottoW = ctx.measureText(firstMottoLine).width;

  // Draw the iconic crimson & gold diamond ribbon beside the motto line (or below if motto is long)
  const ribbonAvailable = rightMargin - 390 - (leftMargin + mottoW + 24);
  if (ribbonAvailable >= 240) {
    drawDiamondMotifRibbon(ctx, leftMargin + mottoW + 24, mottoY - 9, Math.min(440, ribbonAvailable));
  } else {
    const nextMottoY = mottoY + 38;
    if (mottoLines[1]) {
      ctx.fillText(mottoLines[1], leftMargin, nextMottoY);
      drawDiamondMotifRibbon(ctx, leftMargin, nextMottoY + 26, 460);
      headerY = nextMottoY + 56;
    } else {
      drawDiamondMotifRibbon(ctx, leftMargin, nextMottoY + 6, 460);
      headerY = nextMottoY + 34;
    }
  }

  // 4. CENTERED BODY BLOCK (Heading, Certify Line, Candidate Name without Chest Number, Citation Prose)
  const centerX = W / 2;
  const proseFont = `400 46px ${serifBody}`;
  const valueFont = `700 44px ${serifBody}`;
  const lineW = Math.min(contentW - 120, 2320);
  const lineStartX = Math.round(centerX - lineW / 2);

  // Pre-wrap closing text so we can vertically center the entire block cleanly between header and footer
  const organizerPart = data.certOrganizer?.trim()
    ? `, organised by ${data.certOrganizer.trim()}`
    : '';
  const venuePart = data.festVenue?.trim() ? `, held at ${data.festVenue.trim()}` : '';
  const datesPart = (data.festDates?.trim() || data.dateLabel?.trim())
    ? ` on ${data.festDates?.trim() || data.dateLabel?.trim()}`
    : '';
  const closingText = `${(data.festName || 'Festival 2026').trim()}${organizerPart}${venuePart}${datesPart}.`;
  ctx.font = proseFont;
  const closingLines = wrapText(ctx, closingText, lineW);
  const hasSecondClosingLine = Boolean(closingLines[1]);

  const headerBottom = Math.max(headerY + 26, 520);
  const footerTop = H - 430;
  const blockSpan = hasSecondClosingLine ? 590 : 512;
  const bandMidY = (headerBottom + footerTop) / 2;
  const meritY = Math.max(headerBottom + 115, Math.round(bandMidY - blockSpan / 2 + 96));

  // Large Terracotta-Crimson Certificate Heading (Centered)
  const headingText = (data.certTitle?.trim() || 'CERTIFICATE OF MERIT').toUpperCase();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 132px ${serifDisplay}`;
  ctx.fillStyle = '#C83B28';
  ctx.fillText(headingText, centerX, meritY, contentW);

  // "This is to certify that" (Centered)
  const certifyY = meritY + 90;
  ctx.font = `400 50px ${serifBody}`;
  ctx.fillStyle = '#18181B';
  ctx.fillText('This is to certify that', centerX, certifyY);

  // Bold Terracotta Candidate Name (Centered, without chest number)
  const candidateY = certifyY + 112;
  ctx.font = `700 88px ${serifDisplay}`;
  ctx.fillStyle = '#C83B28';
  const candidateLabel = data.candidateName.trim();
  ctx.fillText(candidateLabel, centerX, candidateY, contentW);

  // Formal Dotted-Line Prose Citation (Symmetrically centered across lineW)
  const line1Y = candidateY + 116;
  const line2Y = line1Y + 104;
  const line3Y = line2Y + 98;
  const line4Y = line3Y + 78;

  ctx.textAlign = 'left';
  ctx.font = proseFont;
  ctx.fillStyle = '#18181B';

  // --- Line 1: Representing The [Team / Section] Has Secured [Rank] With [Grade] Grade ---
  let curX = lineStartX;
  const seg1 = 'Representing The ';
  ctx.fillText(seg1, curX, line1Y);
  curX += ctx.measureText(seg1).width;

  const repText = [data.teamName, data.section].filter(Boolean).join(' · ') || 'Official House';
  const seg2 = ' Has Secured ';
  const seg3 = ' With ';
  const seg4 = ' Grade';
  const fixedW1 =
    ctx.measureText(seg1).width +
    ctx.measureText(seg2).width +
    ctx.measureText(seg3).width +
    ctx.measureText(seg4).width;
  const availDotted1 = Math.max(600, lineW - fixedW1);

  const repW = Math.round(availDotted1 * 0.48);
  const rankW = Math.round(availDotted1 * 0.34);
  const gradeW = Math.max(120, availDotted1 - repW - rankW);

  drawDottedField(ctx, curX, line1Y, repW, repText.toUpperCase(), valueFont);
  curX += repW;

  ctx.font = proseFont;
  ctx.fillStyle = '#18181B';
  ctx.fillText(seg2, curX, line1Y);
  curX += ctx.measureText(seg2).width;

  const rankDisplay = formatOrdinalRank(data.position);
  drawDottedField(ctx, curX, line1Y, rankW, rankDisplay, valueFont);
  curX += rankW;

  ctx.font = proseFont;
  ctx.fillStyle = '#18181B';
  ctx.fillText(seg3, curX, line1Y);
  curX += ctx.measureText(seg3).width;

  const gradeDisplay = data.grade && data.grade !== 'None' ? data.grade : 'Merit';
  drawDottedField(ctx, curX, line1Y, gradeW, gradeDisplay, valueFont);
  curX += gradeW;

  ctx.font = proseFont;
  ctx.fillStyle = '#18181B';
  ctx.fillText(seg4, curX, line1Y);

  // --- Line 2: In Competition [Programme Name] at the ---
  let curX2 = lineStartX;
  const pSeg1 = 'In Competition ';
  ctx.fillText(pSeg1, curX2, line2Y);
  curX2 += ctx.measureText(pSeg1).width;

  const pSeg2 = ' at the';
  const progFieldW = Math.max(680, lineW - ctx.measureText(pSeg1).width - ctx.measureText(pSeg2).width);
  const progValue = data.category
    ? `${data.programName.trim()} (${data.category})`
    : data.programName.trim();

  drawDottedField(ctx, curX2, line2Y, progFieldW, progValue, valueFont);
  curX2 += progFieldW;

  ctx.font = proseFont;
  ctx.fillStyle = '#18181B';
  ctx.fillText(pSeg2, curX2, line2Y);

  // --- Lines 3 & 4: Festival Name, Optional Organiser, Venue, and Dates (Centered) ---
  ctx.textAlign = 'center';
  ctx.font = proseFont;
  ctx.fillStyle = '#18181B';
  if (closingLines[0]) ctx.fillText(closingLines[0], centerX, line3Y, lineW);
  if (closingLines[1]) ctx.fillText(closingLines[1], centerX, line4Y, lineW);

  // 7. BOTTOM ROW: PRINCIPAL (LEFT) · OFFICIAL CIRCULAR SEAL (CENTER) · CONTROLLER OF THE FEST (RIGHT)
  drawSignatureLabelBlock(ctx, leftMargin + 310, H - 245, 'Principal');

  const sealCenterY = H - 275;
  drawCircularInstitutionalSeal(ctx, centerX, sealCenterY, data.festName, data.sealText, data.certTitle);

  const signatureTitle = data.signatureLabel?.trim() || 'Controller of the Fest';
  drawSignatureLabelBlock(ctx, rightMargin - 310, H - 245, signatureTitle);

  // 8. Export to crisp A4 Landscape PDF
  let imgData: string;
  try {
    imgData = canvas.toDataURL('image/png');
  } catch {
    await downloadProgrammeCertificatePdf({ ...data, festLogoUrl: '' });
    return;
  }

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });
  doc.addImage(imgData, 'PNG', 0, 0, 297, 210, undefined, 'FAST');

  const fileName = `Certificate_${sanitizeFileSegment(data.candidateName)}_${sanitizeFileSegment(data.programName)}.pdf`;
  doc.save(fileName);
}
