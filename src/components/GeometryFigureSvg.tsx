import { useMemo } from 'react';
import type { QuestionFigure } from '../types/exam';
import { buildFigureScene, FIGURE_VIEWBOX_H, FIGURE_VIEWBOX_W } from '../lib/geometryCatalog';

interface GeometryFigureSvgProps {
  figure: QuestionFigure;
  className?: string;
  decorative?: boolean;
}

/**
 * Crisp vector SVG renderer for any 2D/3D figure in Atenea's catalog.
 * Reads the exact same `FigureScene` primitives drawn by `pdfGeometry.ts`
 * so editor previews match the exported PDF 1:1.
 */
function adaptSvgColor(hex: string | undefined): string | undefined {
  if (!hex) return hex;
  switch (hex.toUpperCase()) {
    case '#18181B':
      return 'var(--svg-ink, #18181B)';
    case '#52525B':
      return 'var(--svg-muted, #52525B)';
    case '#1D3557':
      return 'var(--svg-navy, #1D3557)';
    case '#FFFFFF':
      return 'var(--svg-paper, #FFFFFF)';
    default:
      return hex;
  }
}

export function GeometryFigureSvg({
  figure,
  className = '',
  decorative = false,
}: GeometryFigureSvgProps) {
  const scene = useMemo(() => buildFigureScene(figure), [figure]);

  return (
    <svg
      viewBox={`0 0 ${FIGURE_VIEWBOX_W} ${FIGURE_VIEWBOX_H}`}
      className={className}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : figure.caption?.trim() || `Figura geométrica: ${figure.id}`}
      fill="none"
    >
      {scene.primitives.map((prim, idx) => {
        if (prim.kind === 'polygon') {
          const pts = prim.points.map((pt) => `${pt.x.toFixed(2)},${pt.y.toFixed(2)}`).join(' ');
          return (
            <polygon
              key={idx}
              points={pts}
              fill={adaptSvgColor(prim.fill) ?? 'none'}
              stroke={adaptSvgColor(prim.stroke) ?? 'none'}
              strokeWidth={prim.strokeWidth ?? 1.2}
              strokeDasharray={prim.dashed ? '2.4 2.0' : undefined}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          );
        }

        if (prim.kind === 'line') {
          return (
            <line
              key={idx}
              x1={prim.x1}
              y1={prim.y1}
              x2={prim.x2}
              y2={prim.y2}
              stroke={adaptSvgColor(prim.stroke) ?? 'var(--svg-ink, #18181B)'}
              strokeWidth={prim.strokeWidth ?? 1}
              strokeDasharray={prim.dashed ? '2.4 2.0' : undefined}
              strokeLinecap="round"
            />
          );
        }

        if (prim.kind === 'circle') {
          return (
            <circle
              key={idx}
              cx={prim.cx}
              cy={prim.cy}
              r={prim.r}
              fill={adaptSvgColor(prim.fill) ?? 'none'}
              stroke={adaptSvgColor(prim.stroke) ?? 'none'}
              strokeWidth={prim.strokeWidth ?? 1.2}
              strokeDasharray={prim.dashed ? '2.4 2.0' : undefined}
            />
          );
        }

        if (prim.kind === 'path') {
          const dParts = [`M ${prim.start.x.toFixed(2)} ${prim.start.y.toFixed(2)}`];
          for (const [c1x, c1y, c2x, c2y, ex, ey] of prim.cubics) {
            dParts.push(
              `C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${ex.toFixed(2)} ${ey.toFixed(2)}`
            );
          }
          if (prim.closed) dParts.push('Z');
          return (
            <path
              key={idx}
              d={dParts.join(' ')}
              fill={adaptSvgColor(prim.fill) ?? 'none'}
              stroke={adaptSvgColor(prim.stroke) ?? 'none'}
              strokeWidth={prim.strokeWidth ?? 1.2}
              strokeDasharray={prim.dashed ? '2.4 2.0' : undefined}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        }

        const textAnchor =
          prim.align === 'left' ? 'start' : prim.align === 'right' ? 'end' : 'middle';
        return (
          <text
            key={idx}
            x={prim.x}
            y={prim.y}
            textAnchor={textAnchor}
            fill={adaptSvgColor(prim.color) ?? 'var(--svg-ink, #18181B)'}
            fontSize={prim.fontSize ?? 6.2}
            fontStyle={prim.italic ? 'italic' : 'normal'}
            fontFamily="EB Garamond, Georgia, Times New Roman, serif"
          >
            {prim.text}
          </text>
        );
      })}
    </svg>
  );
}
