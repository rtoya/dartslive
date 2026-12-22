import {
  BOARD_ORDER,
  RADII,
  SECTOR_ANGLE,
  segmentKey,
  targetOf,
  type Segment,
  type TargetId,
} from '@darts/board-core';

export interface BoardSvgProps {
  onSegmentClick?: (segment: Segment) => void;
  /** 陣地ごとの塗り色（TERRITORY の所有者色など）。未指定の陣地は標準配色。 */
  targetColors?: Partial<Record<TargetId, string>>;
  /** 陣地ごとの小さな注記（占領力・奪取に必要なヒット数など）。数字ラベルの下に表示。 */
  targetNotes?: Partial<Record<TargetId, string>>;
  /** 直近の着弾セグメントを光らせる */
  highlight?: Segment | null;
  className?: string;
}

const pt = (r: number, a: number): string => `${(r * Math.sin(a)).toFixed(2)},${(-r * Math.cos(a)).toFixed(2)}`;

function sector(r1: number, r2: number, a1: number, a2: number): string {
  return `M${pt(r2, a1)} A${r2},${r2} 0 0 1 ${pt(r2, a2)} L${pt(r1, a2)} A${r1},${r1} 0 0 0 ${pt(r1, a1)} Z`;
}

const RINGS = [
  { ring: 'single-inner', r1: RADII.outerBull, r2: RADII.tripleInner },
  { ring: 'triple', r1: RADII.tripleInner, r2: RADII.tripleOuter },
  { ring: 'single-outer', r1: RADII.tripleOuter, r2: RADII.doubleInner },
  { ring: 'double', r1: RADII.doubleInner, r2: RADII.doubleOuter },
] as const;

export function BoardSvg({ onSegmentClick, targetColors, targetNotes, highlight, className }: BoardSvgProps) {
  const hk = highlight ? segmentKey(highlight) : null;
  const click = (s: Segment) => onSegmentClick?.(s);
  const interactive = !!onSegmentClick;

  const fillFor = (target: TargetId, base: string, strong: boolean) => {
    const c = targetColors?.[target];
    return c ? { fill: c, fillOpacity: strong ? 0.9 : 0.6 } : { fill: base, fillOpacity: 1 };
  };

  return (
    <svg viewBox="-215 -215 430 430" className={className} role="img" aria-label="ダーツボード">
      <circle r={RADII.doubleOuter + 20} fill="#0b0b12" />
      {BOARD_ORDER.map((number, i) => {
        const a1 = (i - 0.5) * SECTOR_ANGLE;
        const a2 = (i + 0.5) * SECTOR_ANGLE;
        const even = i % 2 === 0;
        return RINGS.map(({ ring, r1, r2 }) => {
          const seg: Segment = { kind: 'number', number, ring };
          const colored = ring === 'triple' || ring === 'double';
          const base = colored ? (even ? '#d1242f' : '#1f9d55') : even ? '#15151c' : '#e8dfc4';
          const f = fillFor(number, base, colored);
          const lit = hk === segmentKey(seg);
          return (
            <path
              key={segmentKey(seg)}
              d={sector(r1, r2, a1, a2)}
              {...f}
              stroke={lit ? '#fff' : '#555'}
              strokeWidth={lit ? 3 : 0.6}
              style={interactive ? { cursor: 'pointer' } : undefined}
              onClick={() => click(seg)}
            >
              <title>{segmentKey(seg)}</title>
            </path>
          );
        });
      })}
      {(['outer', 'inner'] as const).map((ring) => {
        const seg: Segment = { kind: 'bull', ring };
        const r = ring === 'outer' ? RADII.outerBull : RADII.innerBull;
        const f = fillFor(targetOf(seg), ring === 'outer' ? '#1f9d55' : '#d1242f', ring === 'inner');
        return (
          <circle
            key={ring}
            r={r}
            {...f}
            stroke={hk === segmentKey(seg) ? '#fff' : '#555'}
            strokeWidth={hk === segmentKey(seg) ? 3 : 0.6}
            style={interactive ? { cursor: 'pointer' } : undefined}
            onClick={() => click(seg)}
          >
            <title>{segmentKey(seg)}</title>
          </circle>
        );
      })}
      {BOARD_ORDER.map((number, i) => {
        const a = i * SECTOR_ANGLE;
        const [x, y] = pt(RADII.doubleOuter + 22, a).split(',').map(Number) as [number, number];
        const note = targetNotes?.[number];
        return (
          <g key={number} pointerEvents="none">
            <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={17} fontWeight={700} fill="#f4f4f5">
              {number}
            </text>
            {note && (
              <text
                x={(RADII.tripleOuter + 12) * Math.sin(a)}
                y={-(RADII.tripleOuter + 12) * Math.cos(a)}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={11}
                fontWeight={800}
                fill="#fff"
                stroke="#000"
                strokeWidth={2.5}
                paintOrder="stroke"
              >
                {note}
              </text>
            )}
          </g>
        );
      })}
      {targetNotes?.[25] && (
        <text textAnchor="middle" dominantBaseline="central" fontSize={10} fontWeight={800} fill="#fff" stroke="#000" strokeWidth={2.5} paintOrder="stroke" pointerEvents="none">
          {targetNotes[25]}
        </text>
      )}
    </svg>
  );
}
