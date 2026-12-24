import { useEffect, useState } from 'react';
import type { CoverLogo } from '../types/exam';
import { computeLogoBoxMm } from '../lib/coverStyle';

interface CoverLogoRowProps {
  logos: CoverLogo[];
  /** Scale converting printed millimeters to preview pixels */
  mmToPx: (mm: number) => number;
  /** Usable inner width of the printed sheet in millimeters (e.g. 171.9 for Letter) */
  innerWidthMm: number;
  className?: string;
}

/**
 * Returns a single left- or right-aligned logo when it is the sole logo on the cover
 * so surrounding cover text can wrap tightly beside it instead of wasting an entire row.
 */
export function getWrappableSingleLogo(logos: CoverLogo[]): CoverLogo | null {
  if (logos.length !== 1) return null;
  const only = logos[0];
  if (only.align === 'left' || only.align === 'right') return only;
  return null;
}

/**
 * Uses natural image ratio (falling back to async measurement if legacy logo lacks `aspectRatio`)
 * so both floated and row logos match `pdfExport.ts` proportions precisely.
 */
function useMeasuredRatios(logos: CoverLogo[]): Record<string, number> {
  const [measuredRatios, setMeasuredRatios] = useState<Record<string, number>>({});

  useEffect(() => {
    const missing = logos.filter(
      (l) => !l.aspectRatio && measuredRatios[l.id] === undefined
    );
    if (missing.length === 0) return;

    let cancelled = false;
    missing.forEach((logo) => {
      const img = new Image();
      img.onload = () => {
        if (cancelled) return;
        const w = img.naturalWidth || 1;
        const h = img.naturalHeight || 1;
        setMeasuredRatios((prev) => ({ ...prev, [logo.id]: w / h }));
      };
      img.src = logo.dataUrl;
    });
    return () => {
      cancelled = true;
    };
  }, [logos, measuredRatios]);

  return measuredRatios;
}

interface CoverFloatLogoProps {
  logo: CoverLogo;
  mmToPx: (mm: number) => number;
  innerWidthMm: number;
}

/**
 * Floats a single left- or right-aligned cover logo so the institution, title, and
 * subtitle wrap tightly around it without reserving an empty full-width band.
 */
export function CoverFloatLogo({ logo, mmToPx, innerWidthMm }: CoverFloatLogoProps) {
  const measured = useMeasuredRatios([logo]);
  const ratio = logo.aspectRatio ?? measured[logo.id];
  // Cap width at 62% when floated beside text so adjacent text retains readable width
  const maxFloatWidthMm = Math.min(innerWidthMm * 0.62, innerWidthMm - 32);
  const box = computeLogoBoxMm(logo.sizeMm, ratio, maxFloatWidthMm);
  const isRight = logo.align === 'right';

  return (
    <img
      src={logo.dataUrl}
      alt={logo.name}
      style={{
        width: ratio ? `${Math.round(mmToPx(box.widthMm))}px` : 'auto',
        height: ratio ? `${Math.round(mmToPx(box.heightMm))}px` : 'auto',
        maxHeight: `${Math.round(mmToPx(box.heightMm))}px`,
        maxWidth: '62%',
      }}
      className={`block mb-1.5 ${isRight ? 'float-right ml-3.5' : 'float-left mr-3.5'}`}
    />
  );
}

/**
 * Renders cover logos aligned left / center / right with exact aspect-ratio-preserving
 * dimensions matching `pdfExport.ts`. Single alignment groups get the full sheet width
 * so wide horizontal wordmarks grow naturally without leaving empty vertical space.
 */
export function CoverLogoRow({
  logos,
  mmToPx,
  innerWidthMm,
  className = '',
}: CoverLogoRowProps) {
  const measuredRatios = useMeasuredRatios(logos);

  if (logos.length === 0) return null;

  const left = logos.filter((l) => l.align === 'left');
  const center = logos.filter((l) => l.align === 'center');
  const right = logos.filter((l) => l.align === 'right');
  if (left.length === 0 && center.length === 0 && right.length === 0) return null;

  const activeGroups =
    (left.length > 0 ? 1 : 0) +
    (center.length > 0 ? 1 : 0) +
    (right.length > 0 ? 1 : 0);

  const renderGroup = (list: CoverLogo[], maxGroupMm: number, justifyClass: string) => {
    const gapMm = 3.5;
    const count = Math.max(1, list.length);
    const totalGapMm = Math.max(0, count - 1) * gapMm;
    const perLogoMaxW = count === 1 ? maxGroupMm : Math.max(14, (maxGroupMm - totalGapMm) / count);

    return (
      <div
        className={`flex items-center flex-wrap ${justifyClass}`}
        style={{ gap: `${Math.max(4, Math.round(mmToPx(gapMm)))}px` }}
      >
        {list.map((logo) => {
          const ratio = logo.aspectRatio ?? measuredRatios[logo.id];
          const box = computeLogoBoxMm(logo.sizeMm, ratio, perLogoMaxW);
          return (
            <img
              key={logo.id}
              src={logo.dataUrl}
              alt={logo.name}
              style={{
                width: ratio ? `${Math.round(mmToPx(box.widthMm))}px` : 'auto',
                height: ratio ? `${Math.round(mmToPx(box.heightMm))}px` : 'auto',
                maxHeight: `${Math.round(mmToPx(box.heightMm))}px`,
                maxWidth: '100%',
              }}
              className="block shrink-0"
            />
          );
        })}
      </div>
    );
  };

  if (activeGroups === 1) {
    if (left.length > 0) {
      return <div className={className}>{renderGroup(left, innerWidthMm, 'justify-start')}</div>;
    }
    if (center.length > 0) {
      return <div className={className}>{renderGroup(center, innerWidthMm, 'justify-center')}</div>;
    }
    return <div className={className}>{renderGroup(right, innerWidthMm, 'justify-end')}</div>;
  }

  const groupMaxMm = activeGroups === 2 ? innerWidthMm * 0.48 : innerWidthMm * 0.32;
  return (
    <div className={`flex items-center justify-between gap-2 ${className}`}>
      {left.length > 0 && renderGroup(left, groupMaxMm, 'justify-start')}
      {center.length > 0 && renderGroup(center, groupMaxMm, 'justify-center flex-1')}
      {right.length > 0 && renderGroup(right, groupMaxMm, 'justify-end')}
    </div>
  );
}
