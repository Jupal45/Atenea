import { useId, useMemo } from 'react';
import type { QuestionGraph } from '../types/exam';
import { buildGraphScene, GRAPH_VIEWBOX_H, GRAPH_VIEWBOX_W } from '../lib/graphEngine';

interface QuestionGraphSvgProps {
  graph: QuestionGraph;
  className?: string;
  decorative?: boolean;
}

/**
 * Crisp vector SVG renderer for Cartesian graphs in Atenea.
 * Consumes the exact same `GraphScene` primitives as `pdfGraph.ts`
 * so live previews match the exported PDF 1:1.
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
    case '#E4E4E7':
      return 'var(--svg-grid, #E4E4E7)';
    case '#D4D4D8':
      return 'var(--svg-border, #D4D4D8)';
    case '#E2E8F0':
      return 'var(--svg-shade, #E2E8F0)';
    default:
      return hex;
  }
}

export function QuestionGraphSvg({
  graph,
  className = '',
  decorative = false,
}: QuestionGraphSvgProps) {
  const rawClipId = useId();
  const clipId = `atenea-graph-clip-${rawClipId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const scene = useMemo(() => buildGraphScene(graph), [graph]);

  return (
    <svg
      viewBox={`0 0 ${GRAPH_VIEWBOX_W} ${GRAPH_VIEWBOX_H}`}
      className={className}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : graph.caption?.trim() || 'Gráfica cartesiana'}
      fill="none"
    >
      <defs>
        <clipPath id={clipId}>
          <rect
            x={scene.plotBox.x}
            y={scene.plotBox.y}
            width={scene.plotBox.w}
            height={scene.plotBox.h}
          />
        </clipPath>
      </defs>

      {scene.primitives.map((prim, idx) => {
        if (prim.kind === 'rect') {
          return (
            <rect
              key={idx}
              x={prim.x}
              y={prim.y}
              width={prim.w}
              height={prim.h}
              fill={adaptSvgColor(prim.fill) ?? 'none'}
              stroke={adaptSvgColor(prim.stroke) ?? 'none'}
              strokeWidth={prim.strokeWidth ?? 0.5}
            />
          );
        }

        if (prim.kind === 'polygon') {
          const pts = prim.points.map((pt) => `${pt.x.toFixed(2)},${pt.y.toFixed(2)}`).join(' ');
          return (
            <polygon
              key={idx}
              points={pts}
              fill={adaptSvgColor(prim.fill)}
              stroke="none"
            />
          );
        }

        if (prim.kind === 'polyline') {
          const pts = prim.points.map((pt) => `${pt.x.toFixed(2)},${pt.y.toFixed(2)}`).join(' ');
          return (
            <polyline
              key={idx}
              points={pts}
              fill="none"
              stroke={adaptSvgColor(prim.stroke)}
              strokeWidth={prim.strokeWidth}
              strokeDasharray={prim.dashed ? '2.6 1.8' : undefined}
              strokeLinecap="round"
              strokeLinejoin="round"
              clipPath={`url(#${clipId})`}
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
              stroke={adaptSvgColor(prim.stroke)}
              strokeWidth={prim.strokeWidth}
              strokeDasharray={prim.dashed ? '2.2 1.6' : undefined}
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
              strokeWidth={prim.strokeWidth ?? 0.6}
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
            fill={adaptSvgColor(prim.color)}
            fontSize={prim.fontSize}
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
