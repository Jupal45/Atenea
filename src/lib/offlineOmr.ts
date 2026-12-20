import type { DetectedBubbleMark, OptionLetter } from '../types/exam';
import { OPTION_LETTERS } from '../types/exam';
import {
  BUBBLE_SHEET_FIDUCIAL_MARGIN_MM,
  BUBBLE_SHEET_FIDUCIAL_SIZE_MM,
  type BubbleCenterMm,
} from './bubbleLayout';

export interface Point2D {
  x: number;
  y: number;
}

/** Row-major 3x3 homography matrix mapping (x, y, 1) -> (x', y', w'). */
export type Homography = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export interface FiducialQuad {
  tl: Point2D;
  tr: Point2D;
  bl: Point2D;
  br: Point2D;
}

export interface OmrQuestionResult {
  questionNumber: number;
  detectedMark: DetectedBubbleMark;
  scores: number[];
  confidence: number;
}

export interface OmrReadResult {
  alignmentMode: 'fiducials' | 'approximate';
  fiducials: FiducialQuad | null;
  questions: OmrQuestionResult[];
  annotatedImageUrl: string;
}

/**
 * Solves an 8x8 linear system (A * x = b) via Gaussian elimination with partial pivoting.
 */
function solveLinear8(A: number[][], b: number[]): number[] | null {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col += 1) {
    let pivotRow = col;
    let pivotAbs = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r += 1) {
      const val = Math.abs(M[r][col]);
      if (val > pivotAbs) {
        pivotAbs = val;
        pivotRow = r;
      }
    }
    if (pivotAbs < 1e-10) return null;

    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }

    const pivot = M[col][col];
    for (let j = col; j <= n; j += 1) {
      M[col][j] /= pivot;
    }

    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let j = col; j <= n; j += 1) {
        M[r][j] -= factor * M[col][j];
      }
    }
  }

  return M.map((row) => row[n]);
}

/**
 * Computes the perspective homography H mapping 4 source points (e.g. PDF mm coordinates)
 * to 4 destination points (e.g. photo pixel coordinates).
 */
export function computeHomography(
  srcPts: [Point2D, Point2D, Point2D, Point2D],
  dstPts: [Point2D, Point2D, Point2D, Point2D]
): Homography | null {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i += 1) {
    const { x, y } = srcPts[i];
    const { x: u, y: v } = dstPts[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }

  const h = solveLinear8(A, b);
  if (!h) return null;
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

export function applyHomography(h: Homography, x: number, y: number): Point2D {
  const w = h[6] * x + h[7] * y + h[8];
  if (Math.abs(w) < 1e-10) return { x: 0, y: 0 };
  return {
    x: (h[0] * x + h[1] * y + h[2]) / w,
    y: (h[3] * x + h[4] * y + h[5]) / w,
  };
}

/**
 * Computes Otsu's global threshold for a grayscale image (0..255).
 */
export function computeOtsuThreshold(gray: Uint8Array): number {
  const hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i += 1) {
    hist[gray[i]] += 1;
  }

  const total = gray.length;
  let sumAll = 0;
  for (let i = 0; i < 256; i += 1) {
    sumAll += i * hist[i];
  }

  let sumBg = 0;
  let wBg = 0;
  let maxVar = -1;
  let threshold = 128;

  for (let t = 0; t < 256; t += 1) {
    wBg += hist[t];
    if (wBg === 0) continue;
    const wFg = total - wBg;
    if (wFg === 0) break;

    sumBg += t * hist[t];
    const meanBg = sumBg / wBg;
    const meanFg = (sumAll - sumBg) / wFg;
    const between = wBg * wFg * (meanBg - meanFg) * (meanBg - meanFg);
    if (between > maxVar) {
      maxVar = between;
      threshold = t;
    }
  }

  // Clamp threshold so very clean pages still pick up dark squares reliably
  return Math.max(55, Math.min(200, threshold));
}

function downsampleGray(
  gray: Uint8Array,
  width: number,
  height: number,
  maxDim: number
): { data: Uint8Array; width: number; height: number; scaleX: number; scaleY: number } {
  const longest = Math.max(width, height);
  if (longest <= maxDim) {
    return { data: gray, width, height, scaleX: 1, scaleY: 1 };
  }
  const factor = maxDim / longest;
  const dw = Math.max(16, Math.round(width * factor));
  const dh = Math.max(16, Math.round(height * factor));
  const out = new Uint8Array(dw * dh);
  const scaleX = width / dw;
  const scaleY = height / dh;

  for (let y = 0; y < dh; y += 1) {
    const sy = Math.min(height - 1, Math.floor(y * scaleY));
    const rowOff = y * dw;
    const sRowOff = sy * width;
    for (let x = 0; x < dw; x += 1) {
      const sx = Math.min(width - 1, Math.floor(x * scaleX));
      out[rowOff + x] = gray[sRowOff + sx];
    }
  }

  return { data: out, width: dw, height: dh, scaleX, scaleY };
}

interface BlobCandidate {
  cx: number;
  cy: number;
  area: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  solidity: number;
  score: number;
}

/**
 * Finds the 4 black corner alignment fiducials printed on Atenea Page 2
 * (10mm from edges, 4.5mm solid dark squares).
 */
export function findFiducialCenters(
  gray: Uint8Array,
  width: number,
  height: number
): FiducialQuad | null {
  if (width < 40 || height < 40 || gray.length !== width * height) return null;

  const small = downsampleGray(gray, width, height, 600);
  const sw = small.width;
  const sh = small.height;
  const data = small.data;

  const minSide = Math.min(sw, sh);
  const minBlobDim = Math.max(3, Math.floor(minSide * 0.008));
  const maxBlobDim = Math.ceil(minSide * 0.12);
  const minArea = minBlobDim * minBlobDim * 0.7;
  const maxArea = maxBlobDim * maxBlobDim;

  const qW = Math.floor(sw * 0.3);
  const qH = Math.floor(sh * 0.3);

  const searchQuadrant = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    cornerX: number,
    cornerY: number
  ): BlobCandidate | null => {
    // Compute local threshold in the quadrant so shadows across the page do not break detection
    const localPixels = new Uint8Array((x1 - x0) * (y1 - y0));
    let pIdx = 0;
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        localPixels[pIdx] = data[y * sw + x];
        pIdx += 1;
      }
    }
    const localThresh = Math.min(computeOtsuThreshold(localPixels), 175);
    const rw = x1 - x0;
    const rh = y1 - y0;
    const visited = new Uint8Array(rw * rh);
    const queue = new Int32Array(rw * rh);

    let best: BlobCandidate | null = null;

    for (let ly = 0; ly < rh; ly += 1) {
      for (let lx = 0; lx < rw; lx += 1) {
        const lIdx = ly * rw + lx;
        if (visited[lIdx]) continue;
        if (localPixels[lIdx] > localThresh) continue;

        // Connected component BFS
        let head = 0;
        let tail = 0;
        queue[tail] = lIdx;
        tail += 1;
        visited[lIdx] = 1;

        let sumX = 0;
        let sumY = 0;
        let minX = lx;
        let maxX = lx;
        let minY = ly;
        let maxY = ly;
        let area = 0;

        while (head < tail) {
          const cur = queue[head];
          head += 1;
          const cx = cur % rw;
          const cy = (cur - cx) / rw;
          area += 1;
          sumX += cx;
          sumY += cy;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;

          if (cx > 0) {
            const ni = cur - 1;
            if (!visited[ni] && localPixels[ni] <= localThresh) {
              visited[ni] = 1;
              queue[tail] = ni;
              tail += 1;
            }
          }
          if (cx + 1 < rw) {
            const ni = cur + 1;
            if (!visited[ni] && localPixels[ni] <= localThresh) {
              visited[ni] = 1;
              queue[tail] = ni;
              tail += 1;
            }
          }
          if (cy > 0) {
            const ni = cur - rw;
            if (!visited[ni] && localPixels[ni] <= localThresh) {
              visited[ni] = 1;
              queue[tail] = ni;
              tail += 1;
            }
          }
          if (cy + 1 < rh) {
            const ni = cur + rw;
            if (!visited[ni] && localPixels[ni] <= localThresh) {
              visited[ni] = 1;
              queue[tail] = ni;
              tail += 1;
            }
          }
        }

        if (area < minArea || area > maxArea) continue;
        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        if (bw < minBlobDim || bh < minBlobDim || bw > maxBlobDim || bh > maxBlobDim) continue;
        const aspect = bw / bh;
        if (aspect < 0.5 || aspect > 2.0) continue;

        const solidity = area / (bw * bh);
        if (solidity < 0.62) continue;

        const gx = x0 + sumX / area;
        const gy = y0 + sumY / area;

        // Ignore blobs glued straight onto the outer image border (cropped black table edge)
        const touchesOuter =
          gx - bw / 2 <= 1 && cornerX === 0 && bw > minSide * 0.08
            ? true
            : gy - bh / 2 <= 1 && cornerY === 0 && bh > minSide * 0.08;
        if (touchesOuter) continue;

        const distCorner = Math.hypot(gx - cornerX, gy - cornerY) / Math.hypot(sw, sh);
        const aspectPenalty = Math.abs(1 - Math.min(aspect, 1 / aspect));
        const score = solidity * 2.0 - aspectPenalty * 1.1 - distCorner * 1.6;

        if (!best || score > best.score) {
          best = {
            cx: gx * small.scaleX,
            cy: gy * small.scaleY,
            area,
            minX: (x0 + minX) * small.scaleX,
            maxX: (x0 + maxX) * small.scaleX,
            minY: (y0 + minY) * small.scaleY,
            maxY: (y0 + maxY) * small.scaleY,
            solidity,
            score,
          };
        }
      }
    }

    return best;
  };

  const tl = searchQuadrant(0, 0, qW, qH, 0, 0);
  const tr = searchQuadrant(sw - qW, 0, sw, qH, sw, 0);
  const bl = searchQuadrant(0, sh - qH, qW, sh, 0, sh);
  const br = searchQuadrant(sw - qW, sh - qH, sw, sh, sw, sh);

  if (!tl || !tr || !bl || !br) return null;

  // Verify sane quadrilateral geometry
  if (tl.cx >= tr.cx || bl.cx >= br.cx || tl.cy >= bl.cy || tr.cy >= br.cy) return null;
  const spanW = Math.min(tr.cx - tl.cx, br.cx - bl.cx);
  const spanH = Math.min(bl.cy - tl.cy, br.cy - tr.cy);
  if (spanW < width * 0.35 || spanH < height * 0.35) return null;

  // Verify all 4 fiducials are roughly consistent in size
  const sizes = [tl.area, tr.area, bl.area, br.area];
  const minS = Math.min(...sizes);
  const maxS = Math.max(...sizes);
  if (maxS > minS * 4.5) return null;

  return {
    tl: { x: tl.cx, y: tl.cy },
    tr: { x: tr.cx, y: tr.cy },
    bl: { x: bl.cx, y: bl.cy },
    br: { x: br.cx, y: br.cy },
  };
}

/**
 * Bilinear grayscale sample clamped to image boundaries.
 */
export function sampleGrayBilinear(
  gray: Uint8Array,
  width: number,
  height: number,
  x: number,
  y: number
): number {
  const cx = Math.max(0, Math.min(width - 1.001, x));
  const cy = Math.max(0, Math.min(height - 1.001, y));
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const fx = cx - x0;
  const fy = cy - y0;

  const row0 = y0 * width;
  const row1 = (y0 + 1) * width;
  const v00 = gray[row0 + x0];
  const v10 = gray[row0 + x0 + 1];
  const v01 = gray[row1 + x0];
  const v11 = gray[row1 + x0 + 1];

  const top = v00 + (v10 - v00) * fx;
  const bot = v01 + (v11 - v01) * fx;
  return top + (bot - top) * fy;
}

/**
 * Computes a normalized fill score in [0..1] for a single bubble by comparing the
 * inner filled disc brightness against the surrounding local paper ring.
 */
export function scoreBubbleFill(
  gray: Uint8Array,
  width: number,
  height: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number
): number {
  const safeRx = Math.max(2.5, rx);
  const safeRy = Math.max(2.5, ry);

  // Sample surrounding paper ring (immune to shadows & uneven lighting)
  let ringSum = 0;
  let ringCount = 0;
  const ringSteps = 20;
  for (let i = 0; i < ringSteps; i += 1) {
    const a = (i / ringSteps) * Math.PI * 2;
    const px = cx + Math.cos(a) * safeRx * 1.42;
    const py = cy + Math.sin(a) * safeRy * 1.42;
    if (px >= 0 && px < width && py >= 0 && py < height) {
      ringSum += sampleGrayBilinear(gray, width, height, px, py);
      ringCount += 1;
    }
  }
  const ringMean = ringCount > 0 ? ringSum / ringCount : 245;

  // Sample inner disc (r <= 0.72 avoids the printed circular outline stroke)
  let innerSum = 0;
  let innerCount = 0;
  const gridR = 4;
  for (let dy = -gridR; dy <= gridR; dy += 1) {
    for (let dx = -gridR; dx <= gridR; dx += 1) {
      const nx = (dx / gridR) * 0.72;
      const ny = (dy / gridR) * 0.72;
      if (nx * nx + ny * ny > 0.72 * 0.72) continue;
      const px = cx + nx * safeRx;
      const py = cy + ny * safeRy;
      if (px >= 0 && px < width && py >= 0 && py < height) {
        innerSum += sampleGrayBilinear(gray, width, height, px, py);
        innerCount += 1;
      }
    }
  }
  if (innerCount === 0) return 0;

  const innerMean = innerSum / innerCount;
  const denom = Math.max(45, ringMean - 18);
  const raw = (ringMean - innerMean) / denom;
  return Math.max(0, Math.min(1, raw));
}

/**
 * Classifies one row's bubble fill scores into a single letter, 'blank', or 'multiple'.
 */
export function classifyRowBubbles(
  fillScores: number[],
  letters: readonly OptionLetter[] = OPTION_LETTERS,
  options?: { minMark?: number; multipleRatio?: number; minLead?: number }
): { mark: DetectedBubbleMark; confidence: number } {
  const minMark = options?.minMark ?? 0.22;
  const multipleRatio = options?.multipleRatio ?? 0.62;
  const minLead = options?.minLead ?? 0.22;

  if (fillScores.length === 0) {
    return { mark: 'blank', confidence: 0 };
  }

  let bestIdx = 0;
  let best = -1;
  let second = -1;

  for (let i = 0; i < fillScores.length; i += 1) {
    const s = fillScores[i];
    if (s > best) {
      second = best;
      best = s;
      bestIdx = i;
    } else if (s > second) {
      second = s;
    }
  }

  if (best < minMark) {
    return { mark: 'blank', confidence: Math.max(0, 1 - best / minMark) };
  }

  if (second >= minMark && second >= best * multipleRatio && best - second < minLead) {
    return { mark: 'multiple', confidence: Math.min(1, second / best) };
  }

  const margin = Math.max(0, best - Math.max(0, second));
  return {
    mark: letters[bestIdx] ?? 'blank',
    confidence: Math.min(1, margin * 1.4),
  };
}

function loadHtmlImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo cargar la fotografía de la hoja de alveolos.'));
    img.src = dataUrl;
  });
}

function rgbaToGray(data: Uint8ClampedArray, width: number, height: number): Uint8Array {
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i += 1) {
    const o = i * 4;
    gray[i] = Math.round(data[o] * 0.299 + data[o + 1] * 0.587 + data[o + 2] * 0.114);
  }
  return gray;
}

export interface ReadBubbleSheetOptions {
  pageW: number;
  pageH: number;
  optionCount: 4 | 5;
  centers: BubbleCenterMm[];
  openQuestionNumbers: Set<number>;
}

/**
 * Reads a photographed or scanned Atenea Page 2 bubble sheet 100% locally in the browser
 * (no server or internet required) and returns detected marks plus an annotated overlay image.
 */
export async function readBubbleSheetImage(
  dataUrl: string,
  options: ReadBubbleSheetOptions
): Promise<OmrReadResult> {
  const img = await loadHtmlImage(dataUrl);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  const maxDim = 1500;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(100, Math.round(srcW * scale));
  const h = Math.max(100, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Tu navegador no permite procesar la imagen localmente.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const imageData = ctx.getImageData(0, 0, w, h);
  const gray = rgbaToGray(imageData.data, w, h);

  const fiducials = findFiducialCenters(gray, w, h);
  const fmCenter = BUBBLE_SHEET_FIDUCIAL_MARGIN_MM + BUBBLE_SHEET_FIDUCIAL_SIZE_MM / 2;

  let homography: Homography | null = null;
  let alignmentMode: 'fiducials' | 'approximate' = 'approximate';

  if (fiducials) {
    const srcPts: [Point2D, Point2D, Point2D, Point2D] = [
      { x: fmCenter, y: fmCenter },
      { x: options.pageW - fmCenter, y: fmCenter },
      { x: fmCenter, y: options.pageH - fmCenter },
      { x: options.pageW - fmCenter, y: options.pageH - fmCenter },
    ];
    const dstPts: [Point2D, Point2D, Point2D, Point2D] = [
      fiducials.tl,
      fiducials.tr,
      fiducials.bl,
      fiducials.br,
    ];
    homography = computeHomography(srcPts, dstPts);
    if (homography) {
      alignmentMode = 'fiducials';
    }
  }

  const project = (xMm: number, yMm: number): Point2D => {
    if (homography) return applyHomography(homography, xMm, yMm);
    return {
      x: (xMm / options.pageW) * w,
      y: (yMm / options.pageH) * h,
    };
  };

  // Group bubble coordinates by question number
  const byQ = new Map<number, BubbleCenterMm[]>();
  for (const c of options.centers) {
    if (options.openQuestionNumbers.has(c.questionNumber)) continue;
    const list = byQ.get(c.questionNumber);
    if (list) list.push(c);
    else byQ.set(c.questionNumber, [c]);
  }

  const letters = OPTION_LETTERS.slice(0, options.optionCount);
  const questionResults: OmrQuestionResult[] = [];

  // Draw optional alignment frame on the annotated verification canvas
  if (fiducials && alignmentMode === 'fiducials') {
    ctx.save();
    ctx.strokeStyle = 'rgba(29, 53, 87, 0.45)';
    ctx.lineWidth = Math.max(1.5, w * 0.002);
    ctx.beginPath();
    ctx.moveTo(fiducials.tl.x, fiducials.tl.y);
    ctx.lineTo(fiducials.tr.x, fiducials.tr.y);
    ctx.lineTo(fiducials.br.x, fiducials.br.y);
    ctx.lineTo(fiducials.bl.x, fiducials.bl.y);
    ctx.closePath();
    ctx.stroke();

    for (const pt of [fiducials.tl, fiducials.tr, fiducials.bl, fiducials.br]) {
      ctx.fillStyle = '#1D3557';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(4, w * 0.005), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  const sortedQNums = Array.from(byQ.keys()).sort((a, b) => a - b);
  for (const qNum of sortedQNums) {
    const qBubbles = (byQ.get(qNum) ?? []).sort((a, b) => a.optionIndex - b.optionIndex);
    const projected = qBubbles.map((b) => {
      const center = project(b.xMm, b.yMm);
      const edgeX = project(b.xMm + b.radiusMm, b.yMm);
      const edgeY = project(b.xMm, b.yMm + b.radiusMm);
      const rx = Math.hypot(edgeX.x - center.x, edgeX.y - center.y);
      const ry = Math.hypot(edgeY.x - center.x, edgeY.y - center.y);
      return { b, center, rx, ry };
    });

    const scores = projected.map(({ center, rx, ry }) =>
      scoreBubbleFill(gray, w, h, center.x, center.y, rx, ry)
    );
    const { mark, confidence } = classifyRowBubbles(scores, letters);

    questionResults.push({
      questionNumber: qNum,
      detectedMark: mark,
      scores,
      confidence,
    });

    // Draw annotated detection rings so the teacher can verify every mark at a glance
    ctx.save();
    for (let i = 0; i < projected.length; i += 1) {
      const { center, rx, ry } = projected[i];
      const r = Math.max(3, (rx + ry) * 0.55);
      const letter = letters[i];

      if (mark === letter) {
        ctx.strokeStyle = '#1D3557';
        ctx.lineWidth = Math.max(2, r * 0.28);
        ctx.fillStyle = 'rgba(29, 53, 87, 0.22)';
        ctx.beginPath();
        ctx.arc(center.x, center.y, r * 1.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (mark === 'multiple' && scores[i] >= 0.22) {
        ctx.strokeStyle = '#B91C1C';
        ctx.lineWidth = Math.max(2, r * 0.25);
        ctx.beginPath();
        ctx.arc(center.x, center.y, r * 1.15, 0, Math.PI * 2);
        ctx.stroke();
      } else if (mark === 'blank') {
        ctx.strokeStyle = 'rgba(185, 28, 28, 0.35)';
        ctx.lineWidth = Math.max(1, r * 0.14);
        ctx.beginPath();
        ctx.arc(center.x, center.y, r * 1.0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  return {
    alignmentMode,
    fiducials,
    questions: questionResults,
    annotatedImageUrl: canvas.toDataURL('image/jpeg', 0.86),
  };
}
