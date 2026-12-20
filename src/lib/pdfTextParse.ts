import { normalizeExamCode } from './review';

const EXCLUDED_ID_WORDS = new Set(['GRUPO', 'FECHA', 'FIRMA', 'VALOR', 'TOTAL', 'PAGES']);

function pickValidExamId(text: string): string | null {
  // Prefer the exact Atenea footer / badge pattern ("ID: XXXXX ·" or "ID: XXXXX")
  const strictRe = /\bID:\s*([A-Z0-9]{5})\b/g;
  let m: RegExpExecArray | null;
  while ((m = strictRe.exec(text)) !== null) {
    const candidate = m[1];
    if (EXCLUDED_ID_WORDS.has(candidate)) continue;
    // Prefer candidates with at least one digit or appearing in uppercase context
    return normalizeExamCode(candidate);
  }
  return null;
}

/**
 * Extracts Atenea's 5-character exam ID (`ID: XXXXX`) from extracted PDF text pages.
 * Checks page 2 (bubble sheet badge/footer) first, then page 1 and remaining pages,
 * and requires strict uppercase codes so labels like "Matrícula / ID: Grupo" never false-match.
 */
export function extractExamCodeFromPdfText(pagesText: string[]): string | null {
  // Check exact "ID: XXXXX ·" footer signature across all pages first
  for (const page of pagesText) {
    const footerMatch = page.match(/\bID:\s*([A-Z0-9]{5})\s*·/);
    if (footerMatch?.[1] && !EXCLUDED_ID_WORDS.has(footerMatch[1])) {
      return normalizeExamCode(footerMatch[1]);
    }
  }
  // Then check page 2 (bubble sheet) before page 1 (cover form fields)
  const ordered =
    pagesText.length >= 2
      ? [pagesText[1], pagesText[0], ...pagesText.slice(2)]
      : pagesText;
  for (const page of ordered) {
    const found = pickValidExamId(page);
    if (found) return found;
  }
  return null;
}

/**
 * Extracts a version code like `V-01` or `V-12` from extracted PDF text pages.
 */
export function extractVersionCodeFromPdfText(pagesText: string[]): string | null {
  for (const page of pagesText) {
    const match = page.match(/\b(V-\d{2,3})\b/i);
    if (match?.[1]) {
      return match[1].toUpperCase();
    }
  }
  return null;
}

/**
 * Detects which 1-based question numbers are marked "Respuesta abierta" in the PDF text
 * when no local version matched.
 */
export function detectOpenQuestionsFromPdfText(pagesText: string[]): Set<number> {
  const openSet = new Set<number>();
  const joined = pagesText.slice(2).join('\n');
  const lines = joined.split(/\r?\n/);
  let currentQ: number | null = null;
  for (const raw of lines) {
    const line = raw.trim();
    const numMatch = line.match(/^(\d{1,3})\.\s+/);
    if (numMatch) {
      currentQ = Number(numMatch[1]);
    }
    if (currentQ !== null && /respuesta\s+abierta/i.test(line)) {
      openSet.add(currentQ);
    }
  }
  return openSet;
}

/**
 * Fallback scanner for uncompressed PDF streams (such as jsPDF outputs)
 * to recover `ID: XXXXX` and `V-XX` directly from raw bytes if text extraction
 * cannot run or misses a footer line.
 */
export function extractRawPdfCodeAndVersion(bytes: Uint8Array): {
  pdfCode: string | null;
  versionCode: string | null;
} {
  // Decode bytes as Latin-1 safely without throwing on binary segments
  const chunkSize = 16384;
  let pdfCode: string | null = null;
  let versionCode: string | null = null;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const end = Math.min(bytes.length, offset + chunkSize + 64);
    let text = '';
    for (let i = offset; i < end; i += 1) {
      const b = bytes[i];
      text += b >= 32 && b <= 126 ? String.fromCharCode(b) : ' ';
    }
    if (!pdfCode) {
      pdfCode = pickValidExamId(text);
    }
    if (!versionCode) {
      const vMatch = text.match(/\b(V-\d{2,3})\b/i);
      if (vMatch?.[1]) {
        versionCode = vMatch[1].toUpperCase();
      }
    }
    if (pdfCode && versionCode) break;
  }
  return { pdfCode, versionCode };
}
