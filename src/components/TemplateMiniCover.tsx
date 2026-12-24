import type { CoverConfig } from '../types/exam';
import {
  alignClassFor,
  fontFamilyCssFor,
  letterSpacingEmFor,
  mergeCoverTypography,
  normalizeCoverExtraTexts,
} from '../lib/coverStyle';
import { CoverFloatLogo, CoverLogoRow, getWrappableSingleLogo } from './CoverLogoRow';

interface TemplateMiniCoverProps {
  cover: CoverConfig;
  className?: string;
}

/**
 * Compact Letter-proportion thumbnail of a cover design for template cards.
 * Strictly isolated as bright paper (.pdf-sheet-isolated) even in dark mode.
 */
export function TemplateMiniCover({ cover, className = '' }: TemplateMiniCoverProps) {
  const typography = mergeCoverTypography(cover.typography);
  const extraTexts = normalizeCoverExtraTexts(cover.extraTexts);
  const headerExtraTexts = extraTexts.filter((t) => t.position === 'header' && t.text.trim());
  const afterInstExtraTexts = extraTexts.filter(
    (t) => t.position === 'after-institution' && t.text.trim()
  );
  const footerExtraTexts = extraTexts.filter((t) => t.position === 'footer' && t.text.trim());
  const wrappableLogo = getWrappableSingleLogo(cover.logos);
  const topLeftLogos = cover.logos.filter((l) => l.align === 'top-left');
  const topRightLogos = cover.logos.filter((l) => l.align === 'top-right');
  const bottomLeftLogos = cover.logos.filter((l) => l.align === 'bottom-left');
  const bottomRightLogos = cover.logos.filter((l) => l.align === 'bottom-right');
  const rowLogos = cover.logos.filter(
    (l) => l.align === 'left' || l.align === 'center' || l.align === 'right'
  );
  const mmToPx = (mm: number) => Math.max(8, Math.round(mm * 0.56));
  const activeFields = cover.studentFields.filter((f) => f.enabled).slice(0, 3);
  const trackingCss = (font: CoverConfig['typography']['title']['font']) => {
    const em = letterSpacingEmFor(font);
    return em !== 0 ? `${em}em` : undefined;
  };

  return (
    <div
      aria-hidden="true"
      className={`pdf-sheet-isolated relative bg-white aspect-[8.5/11] w-full overflow-hidden flex flex-col justify-between p-4 select-none ${
        cover.style === 'academic'
          ? 'border border-[#1D3557]/75 ring-2 ring-inset ring-white outline outline-1 outline-[#1D3557]/30 -outline-offset-4'
          : 'border border-[#E4E4E7]'
      } ${className}`}
    >
      {cover.style === 'editorial' && (
        <>
          <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#1D3557]" />
          <div className="absolute left-[7px] top-0 bottom-0 w-[1px] bg-[#93C5FD]/80" />
        </>
      )}

      {cover.style === 'minimal' && (
        <div className="absolute left-4 right-4 top-2.5 flex items-center">
          <div className="h-px flex-1 bg-[#E4E4E7]" />
        </div>
      )}

      {(topLeftLogos.length > 0 || topRightLogos.length > 0) && (
        <div
          className={`flex items-center justify-between gap-1 mb-1 ${cover.style === 'editorial' ? 'pl-2' : ''}`}
        >
          <div className="flex items-center gap-1" data-cover-logo-corner="top-left">
            {topLeftLogos.map((logo) => (
              <img
                key={logo.id}
                src={logo.dataUrl}
                alt={logo.name}
                style={{ height: `${Math.max(8, Math.round(logo.sizeMm * 0.45))}px` }}
                className="w-auto object-contain"
              />
            ))}
          </div>
          <div className="flex items-center gap-1" data-cover-logo-corner="top-right">
            {topRightLogos.map((logo) => (
              <img
                key={logo.id}
                src={logo.dataUrl}
                alt={logo.name}
                style={{ height: `${Math.max(8, Math.round(logo.sizeMm * 0.45))}px` }}
                className="w-auto object-contain"
              />
            ))}
          </div>
        </div>
      )}

      <div className={`${cover.style === 'editorial' ? 'pl-2' : ''} ${cover.style === 'minimal' ? 'pt-1.5' : ''}`}>
        {!wrappableLogo && rowLogos.length > 0 && (
          <CoverLogoRow
            logos={rowLogos}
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

          {headerExtraTexts.map((item) => (
            <p
              key={item.id}
              data-cover-extra="header"
              style={{
                fontSize: `${Math.max(4, Math.min(7.5, item.style.sizePt * 0.34)).toFixed(1)}px`,
                fontFamily: fontFamilyCssFor(item.style.font),
                letterSpacing: trackingCss(item.style.font),
              }}
              className={`${
                item.style.bold ? 'font-bold' : 'font-normal'
              } text-[#52525B] line-clamp-1 mb-0.5 ${alignClassFor(item.style.align)}`}
            >
              {item.text}
            </p>
          ))}

          <p
            data-cover-role="title"
            style={{
              fontSize: `${Math.max(7.5, Math.min(14, typography.title.sizePt * 0.33)).toFixed(1)}px`,
              fontFamily: fontFamilyCssFor(typography.title.font),
              letterSpacing: trackingCss(typography.title.font),
            }}
            className={`${
              typography.title.bold ? 'font-bold' : 'font-normal'
            } leading-[1.15] text-[#18181B] line-clamp-2 ${alignClassFor(
              typography.title.align
            )}`}
          >
            {cover.title.trim() || 'Evaluación académica'}
          </p>

          {cover.subtitle.trim() && (
            <p
              data-cover-role="subtitle"
              style={{
                fontSize: `${Math.max(4.5, Math.min(8.5, typography.subtitle.sizePt * 0.34)).toFixed(1)}px`,
                fontFamily: fontFamilyCssFor(typography.subtitle.font),
                letterSpacing: trackingCss(typography.subtitle.font),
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

          {cover.institution.trim() && (
            <p
              data-cover-role="institution"
              style={{
                fontSize: `${Math.max(4.5, Math.min(8, typography.institution.sizePt * 0.34)).toFixed(1)}px`,
                fontFamily: fontFamilyCssFor(typography.institution.font),
                letterSpacing: trackingCss(typography.institution.font),
              }}
              className={`mt-0.5 ${
                typography.institution.bold ? 'font-bold' : 'font-normal'
              } tracking-[0.08em] text-[#52525B] uppercase line-clamp-1 ${alignClassFor(
                typography.institution.align
              )}`}
            >
              {cover.institution}
            </p>
          )}

          {afterInstExtraTexts.map((item) => (
            <p
              key={item.id}
              data-cover-extra="after-institution"
              style={{
                fontSize: `${Math.max(4, Math.min(7.5, item.style.sizePt * 0.34)).toFixed(1)}px`,
                fontFamily: fontFamilyCssFor(item.style.font),
                letterSpacing: trackingCss(item.style.font),
              }}
              className={`mt-0.5 ${
                item.style.bold ? 'font-bold' : 'font-normal'
              } text-[#52525B] line-clamp-1 ${alignClassFor(item.style.align)}`}
            >
              {item.text}
            </p>
          ))}
        </div>

        {/* Rule matching PDF cover divider */}
        <div className="mt-2.5 flex items-center gap-1">
          {cover.style === 'editorial' && <div className="h-[1.5px] w-6 bg-[#1D3557]" />}
          <div className="h-px flex-1 bg-[#E4E4E7]" />
        </div>

        {/* Subtle metadata lines echoing the real cover grid */}
        <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1.5">
          <div className="h-[3px] w-3/4 bg-[#E4E4E7]" />
          <div className="h-[3px] w-1/2 bg-[#E4E4E7]" />
        </div>

        {activeFields.length > 0 && (
          <div className="mt-2.5 border border-[#D4D4D8] overflow-hidden">
            <div className="h-1.5 bg-[#EEF2F7] border-b border-[#E4E4E7]" />
            <div className="p-1.5 space-y-1.5">
              {activeFields.map((f) => (
                <div key={f.id} className="flex items-end gap-1">
                  <div className="h-[2.5px] w-4 bg-[#A1A1AA] shrink-0" />
                  <div className="h-px flex-1 bg-[#D4D4D8]" />
                </div>
              ))}
            </div>
          </div>
        )}

        {cover.instructions.trim() && (
          <div className="mt-2 space-y-1">
            <div className="h-[2px] w-full bg-[#F0F0F2]" />
            <div className="h-[2px] w-5/6 bg-[#F0F0F2]" />
            <div className="h-[2px] w-2/3 bg-[#F0F0F2]" />
          </div>
        )}
      </div>

      <div className={`pt-2 space-y-0.5 ${cover.style === 'editorial' ? 'pl-2' : ''}`}>
        {footerExtraTexts.map((item) => (
          <p
            key={item.id}
            data-cover-extra="footer"
            style={{
              fontSize: `${Math.max(4, Math.min(7.5, item.style.sizePt * 0.34)).toFixed(1)}px`,
              fontFamily: fontFamilyCssFor(item.style.font),
              letterSpacing: trackingCss(item.style.font),
            }}
            className={`${
              item.style.bold ? 'font-bold' : 'font-normal'
            } text-[#52525B] line-clamp-1 ${alignClassFor(item.style.align)}`}
          >
            {item.text}
          </p>
        ))}
        <div className="flex items-end justify-between gap-1 text-[4px] text-[#A1A1AA] font-mono">
          {bottomLeftLogos.length > 0 ? (
            <div className="flex items-center gap-1" data-cover-logo-corner="bottom-left">
              {bottomLeftLogos.map((logo) => (
                <img
                  key={logo.id}
                  src={logo.dataUrl}
                  alt={logo.name}
                  style={{ height: `${Math.max(8, Math.round(logo.sizeMm * 0.45))}px` }}
                  className="w-auto object-contain"
                />
              ))}
            </div>
          ) : (
            <span>Pág. 1</span>
          )}
          {bottomRightLogos.length > 0 ? (
            <div className="flex items-center gap-1" data-cover-logo-corner="bottom-right">
              {bottomRightLogos.map((logo) => (
                <img
                  key={logo.id}
                  src={logo.dataUrl}
                  alt={logo.name}
                  style={{ height: `${Math.max(8, Math.round(logo.sizeMm * 0.45))}px` }}
                  className="w-auto object-contain"
                />
              ))}
            </div>
          ) : (
            <span>Atenea</span>
          )}
        </div>
      </div>
    </div>
  );
}
