import type { CoverConfig } from '../types/exam';
import { alignClassFor, fontFamilyCssFor, mergeCoverTypography } from '../lib/coverStyle';
import { CoverFloatLogo, CoverLogoRow, getWrappableSingleLogo } from './CoverLogoRow';

interface TemplateMiniCoverProps {
  cover: CoverConfig;
  className?: string;
}

/**
 * Compact Letter-proportion thumbnail of a cover design for template cards.
 * Uses pure HTML/CSS and the exact font/style/logo rules from CoverEditor.
 */
export function TemplateMiniCover({ cover, className = '' }: TemplateMiniCoverProps) {
  const typography = mergeCoverTypography(cover.typography);
  const wrappableLogo = getWrappableSingleLogo(cover.logos);
  const mmToPx = (mm: number) => Math.max(8, Math.round(mm * 0.56));
  const activeFields = cover.studentFields.filter((f) => f.enabled).slice(0, 3);

  return (
    <div
      aria-hidden="true"
      className={`relative bg-white aspect-[8.5/11] w-full overflow-hidden flex flex-col justify-between p-4 select-none ${
        cover.style === 'academic'
          ? 'border border-[#18181B] ring-2 ring-inset ring-white outline outline-1 outline-[#18181B] -outline-offset-4'
          : 'border border-[#E4E4E7]'
      } ${className}`}
    >
      {cover.style === 'editorial' && (
        <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#1D3557]" />
      )}

      <div className={cover.style === 'editorial' ? 'pl-1.5' : ''}>
        {!wrappableLogo && cover.logos.length > 0 && (
          <CoverLogoRow
            logos={cover.logos}
            mmToPx={mmToPx}
            innerWidthMm={171.9}
            className="mb-1.5"
          />
        )}

        <div className="flow-root">
          {wrappableLogo && (
            <CoverFloatLogo
              logo={wrappableLogo}
              mmToPx={mmToPx}
              innerWidthMm={171.9}
            />
          )}

          {cover.institution.trim() && (
            <p
              style={{
                fontSize: `${Math.max(4.5, Math.min(8, typography.institution.sizePt * 0.34)).toFixed(1)}px`,
                fontFamily: fontFamilyCssFor(typography.institution.font),
              }}
              className={`${
                typography.institution.bold ? 'font-bold' : 'font-normal'
              } tracking-[0.08em] text-[#52525B] uppercase line-clamp-1 mb-0.5 ${alignClassFor(
                typography.institution.align
              )}`}
            >
              {cover.institution}
            </p>
          )}

          <p
            style={{
              fontSize: `${Math.max(7.5, Math.min(14, typography.title.sizePt * 0.33)).toFixed(1)}px`,
              fontFamily: fontFamilyCssFor(typography.title.font),
            }}
            className={`${
              typography.title.bold ? 'font-bold' : 'font-normal'
            } leading-[1.15] text-[#18181B] line-clamp-2 ${alignClassFor(
              typography.title.align
            )}`}
          >
            {cover.title.trim() || 'Examen de matemáticas'}
          </p>

          {cover.subtitle.trim() && (
            <p
              style={{
                fontSize: `${Math.max(4.5, Math.min(8.5, typography.subtitle.sizePt * 0.34)).toFixed(1)}px`,
                fontFamily: fontFamilyCssFor(typography.subtitle.font),
              }}
              className={`mt-0.5 ${
                typography.subtitle.bold ? 'font-bold' : 'font-normal'
              } italic text-[#71717A] line-clamp-1 ${alignClassFor(
                typography.subtitle.align
              )}`}
            >
              {cover.subtitle}
            </p>
          )}
        </div>

        {/* Subtle metadata lines echoing the real cover grid */}
        <div className="mt-3 grid grid-cols-2 gap-x-2 gap-y-1.5">
          <div className="h-[3px] w-3/4 bg-[#E4E4E7]" />
          <div className="h-[3px] w-1/2 bg-[#E4E4E7]" />
        </div>

        {activeFields.length > 0 && (
          <div className="mt-3 border border-[#E4E4E7] p-1.5 space-y-1.5">
            {activeFields.map((f) => (
              <div key={f.id} className="flex items-end gap-1">
                <div className="h-[2.5px] w-4 bg-[#A1A1AA] shrink-0" />
                <div className="h-px flex-1 bg-[#D4D4D8]" />
              </div>
            ))}
          </div>
        )}

        {cover.instructions.trim() && (
          <div className="mt-2.5 space-y-1">
            <div className="h-[2px] w-full bg-[#F0F0F2]" />
            <div className="h-[2px] w-5/6 bg-[#F0F0F2]" />
            <div className="h-[2px] w-2/3 bg-[#F0F0F2]" />
          </div>
        )}
      </div>

      <div
        className={`pt-2 flex items-center justify-between text-[4px] text-[#A1A1AA] font-mono ${
          cover.style === 'editorial' ? 'pl-1.5' : ''
        }`}
      >
        <span>Pág. 1</span>
        <span>Atenea</span>
      </div>
    </div>
  );
}
