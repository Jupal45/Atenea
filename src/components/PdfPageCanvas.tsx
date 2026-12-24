import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  destroyPdfDocument,
  loadPdfDocument,
  renderPdfPageToCanvas,
  type LoadedPdfDoc,
} from '../lib/pdfRenderer';

interface PdfPageCanvasProps {
  pdfBytes: Uint8Array | null;
  /** 1-indexed page number to render. When omitted, renders pages starting at `startPage`. */
  pageNumber?: number;
  /** Render a contiguous range of pages starting at `startPage` (inclusive) when `pageNumber` is omitted. */
  startPage?: number;
  /** Optional aspect ratio class (e.g. 'aspect-[8.5/11]') used while the very first render loads */
  aspectClass?: string;
  /** Maximum logical CSS width for HiDPI canvas scaling */
  maxRenderWidthPx?: number;
  /** Label for accessibility */
  label?: string;
  /** Called once the PDF finishes loading so parent toolbars can show exact page counts */
  onLoaded?: (numPages: number) => void;
  className?: string;
}

/**
 * Renders one or more REAL pages of an in-memory jsPDF document via pdf.js onto
 * high-DPI canvases so the preview matches the downloaded final PDF pixel-for-pixel.
 */
export function PdfPageCanvas({
  pdfBytes,
  pageNumber,
  startPage = 1,
  aspectClass = 'aspect-[8.5/11]',
  maxRenderWidthPx = 680,
  label = 'Vista previa del PDF',
  onLoaded,
  className = '',
}: PdfPageCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pdfDoc, setPdfDoc] = useState<LoadedPdfDoc | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState('');
  const [hasRenderedOnce, setHasRenderedOnce] = useState(false);

  const activeDocRef = useRef<LoadedPdfDoc | null>(null);

  // Load pdf.js document whenever pdfBytes changes
  useEffect(() => {
    if (!pdfBytes) {
      if (activeDocRef.current) {
        void destroyPdfDocument(activeDocRef.current);
        activeDocRef.current = null;
      }
      setPdfDoc(null);
      setNumPages(0);
      setRendering(false);
      return;
    }

    let cancelled = false;
    setError('');
    setRendering(true);

    loadPdfDocument(pdfBytes)
      .then((doc) => {
        if (cancelled) {
          void destroyPdfDocument(doc);
          return;
        }
        const prev = activeDocRef.current;
        activeDocRef.current = doc;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        onLoaded?.(doc.numPages);
        if (prev && prev !== doc) {
          // Defer destruction slightly so in-flight canvas draws finish cleanly
          window.setTimeout(() => {
            void destroyPdfDocument(prev);
          }, 150);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('No se pudo renderizar la vista previa del PDF.');
          setRendering(false);
        }
      });

    return () => {
      cancelled = true;
    };
    // Intentionally exclude onLoaded identity to avoid unnecessary reloads
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfBytes]);

  useEffect(() => {
    return () => {
      if (activeDocRef.current) {
        void destroyPdfDocument(activeDocRef.current);
        activeDocRef.current = null;
      }
    };
  }, []);

  const pagesToRender =
    numPages === 0
      ? []
      : pageNumber !== undefined
        ? pageNumber >= 1 && pageNumber <= numPages
          ? [pageNumber]
          : []
        : Array.from(
            { length: Math.max(0, numPages - startPage + 1) },
            (_, idx) => startPage + idx
          );

  if (error) {
    return (
      <div
        className={`pdf-sheet-isolated w-full ${aspectClass} bg-white border border-[#E4E4E7] flex items-center justify-center p-6 text-center text-xs text-[#991B1B] ${className}`}
      >
        {error}
      </div>
    );
  }

  if (pdfDoc && numPages > 0 && pagesToRender.length === 0) {
    return (
      <div
        className={`pdf-sheet-isolated w-full ${aspectClass} bg-white border border-[#E4E4E7] paper-sheet flex items-center justify-center p-6 text-center text-xs text-[#71717A] ${className}`}
      >
        Esta sección no tiene páginas en el PDF generado.
      </div>
    );
  }

  if (!pdfDoc || pagesToRender.length === 0) {
    return (
      <div
        className={`pdf-sheet-isolated w-full ${aspectClass} bg-white border border-[#E4E4E7] paper-sheet flex items-center justify-center text-xs text-[#71717A] gap-2 ${className}`}
      >
        <Loader2 className="w-4 h-4 animate-spin text-[#1D3557]" />
        <span>Generando vista previa…</span>
      </div>
    );
  }

  return (
    <div ref={containerRef} className={`relative space-y-6 ${className}`}>
      {pagesToRender.map((pNum) => (
        <SinglePdfCanvasPage
          key={pNum}
          pdfDoc={pdfDoc}
          pageNumber={pNum}
          maxRenderWidthPx={maxRenderWidthPx}
          label={`${label} — Página ${pNum}`}
          onRendered={() => {
            setHasRenderedOnce(true);
            setRendering(false);
          }}
        />
      ))}

      {rendering && hasRenderedOnce && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute top-3 right-3 inline-flex items-center gap-1.5 bg-white/95 border border-[#E4E4E7] px-2.5 py-1 text-[11px] text-[#52525B]"
        >
          <Loader2 className="w-3 h-3 animate-spin text-[#1D3557]" />
          <span>Actualizando PDF…</span>
        </div>
      )}
    </div>
  );
}

interface SinglePdfCanvasPageProps {
  pdfDoc: LoadedPdfDoc;
  pageNumber: number;
  maxRenderWidthPx: number;
  label: string;
  onRendered: () => void;
}

function SinglePdfCanvasPage({
  pdfDoc,
  pageNumber,
  maxRenderWidthPx,
  label,
  onRendered,
}: SinglePdfCanvasPageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    const widthHint = Math.min(
      maxRenderWidthPx,
      canvas.parentElement?.clientWidth || maxRenderWidthPx
    );

    renderPdfPageToCanvas(pdfDoc, pageNumber, canvas, Math.max(300, widthHint))
      .then(() => {
        if (!cancelled) onRendered();
      })
      .catch(() => {
        if (!cancelled) onRendered();
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfDoc, pageNumber, maxRenderWidthPx]);

  return (
    <div
      data-pdf-page={pageNumber}
      className="pdf-sheet-isolated bg-white border border-[#E4E4E7] paper-sheet overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label}
        className="block w-full h-auto"
      />
    </div>
  );
}
