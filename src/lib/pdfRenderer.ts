import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerSource from 'pdfjs-dist/build/pdf.worker.min.mjs?raw';

export type LoadedPdfDoc = pdfjsLib.PDFDocumentProxy;

const loadingTasks = new WeakMap<LoadedPdfDoc, pdfjsLib.PDFDocumentLoadingTask>();
let sharedWorker: pdfjsLib.PDFWorker | null = null;
let sharedWorkerBlobUrl: string | null = null;

function getSharedPdfWorker(): pdfjsLib.PDFWorker | undefined {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    return undefined;
  }
  if (sharedWorker) return sharedWorker;
  try {
    const blob = new Blob([pdfWorkerSource], { type: 'text/javascript' });
    sharedWorkerBlobUrl = URL.createObjectURL(blob);
    const port = new Worker(sharedWorkerBlobUrl, { type: 'module' });
    sharedWorker = pdfjsLib.PDFWorker.create({ port });
    return sharedWorker;
  } catch {
    if (sharedWorkerBlobUrl) {
      URL.revokeObjectURL(sharedWorkerBlobUrl);
      sharedWorkerBlobUrl = null;
    }
    return undefined;
  }
}

/**
 * Loads raw PDF bytes with pdf.js directly in memory (zero network requests).
 */
export async function loadPdfDocument(bytes: Uint8Array | ArrayBuffer): Promise<LoadedPdfDoc> {
  const copy =
    bytes instanceof Uint8Array
      ? bytes.slice()
      : new Uint8Array(bytes.slice(0));
  const worker = getSharedPdfWorker();
  const loadingTask = pdfjsLib.getDocument({
    data: copy,
    useSystemFonts: true,
    ...(worker ? { worker } : {}),
  });
  const doc = await loadingTask.promise;
  loadingTasks.set(doc, loadingTask);
  return doc;
}

/**
 * Cleanly releases memory and worker resources associated with a loaded PDF document.
 */
export async function destroyPdfDocument(doc: LoadedPdfDoc | null | undefined): Promise<void> {
  if (!doc) return;
  const task = loadingTasks.get(doc);
  loadingTasks.delete(doc);
  try {
    if (task) {
      await task.destroy();
    } else {
      await doc.cleanup();
    }
  } catch {
    // Ignore errors when destroying already-disposed documents
  }
}

/**
 * Renders a single PDF page (1-indexed) onto a canvas at crisp HiDPI resolution
 * matching the target CSS display width.
 */
export async function renderPdfPageToCanvas(
  pdfDoc: LoadedPdfDoc,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  targetCssWidthPx: number
): Promise<{ width: number; height: number }> {
  const page = await pdfDoc.getPage(pageNumber);
  const baseViewport = page.getViewport({ scale: 1 });
  const cssW = Math.max(120, targetCssWidthPx);
  const cssScale = cssW / baseViewport.width;
  const dpr =
    typeof window !== 'undefined'
      ? Math.min(2.5, Math.max(1, window.devicePixelRatio || 1))
      : 1.5;
  const viewport = page.getViewport({ scale: cssScale * dpr });

  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  canvas.style.width = '100%';
  canvas.style.height = 'auto';

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { width: baseViewport.width, height: baseViewport.height };
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({
    canvas,
    canvasContext: ctx,
    viewport,
  }).promise;

  return { width: baseViewport.width, height: baseViewport.height };
}

/**
 * Extracts plain text from every page of a PDF completely offline.
 */
export async function extractPdfTextPages(bytes: Uint8Array | ArrayBuffer): Promise<string[]> {
  const doc = await loadPdfDocument(bytes);
  try {
    const pages: string[] = [];
    for (let p = 1; p <= doc.numPages; p += 1) {
      const page = await doc.getPage(p);
      const textContent = await page.getTextContent();
      const parts: string[] = [];
      for (const item of textContent.items) {
        if ('str' in item && typeof item.str === 'string') {
          parts.push(item.str);
        }
      }
      pages.push(parts.join(' ').replace(/\s+/g, ' ').trim());
    }
    return pages;
  } finally {
    await destroyPdfDocument(doc);
  }
}

/**
 * Renders a single PDF page (1-indexed) to a PNG data URL completely offline
 * (used to read the filled reference answer key sheet PDF via local OMR).
 */
export async function renderPdfPageToDataUrl(
  bytes: Uint8Array | ArrayBuffer,
  pageNumber = 1,
  targetWidthPx = 1280
): Promise<string> {
  const doc = await loadPdfDocument(bytes);
  try {
    const page = await doc.getPage(pageNumber);
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = Math.max(1, targetWidthPx / Math.max(1, baseViewport.width));
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No se pudo renderizar la hoja clave.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    return canvas.toDataURL('image/png');
  } finally {
    await destroyPdfDocument(doc);
  }
}

/**
 * Converts raw PDF bytes into a browser Blob URL for native viewing or downloading.
 */
export function createPdfBlobUrl(bytes: Uint8Array): string {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: 'application/pdf' });
  return URL.createObjectURL(blob);
}
