import { formatValue, type AlignedLabel } from '../../ConcentricRainbow';

// Aligned (centered) diagram: 4 concentric circles sharing one center, plus a label
// placed outside all circles for "Residing". Ordered outer -> inner, matching content
// order below: band for ring i sits between ARINGS[i+1].r (or 0) and ARINGS[i].r.
const ACX = 220, ACY = 230;
const ARINGS = [
  { r: 190, fill: '#93c5fd', textFill: '#1e3a8a' }, // In conversation (outer, single label)
  { r: 145, fill: '#60a5fa', textFill: '#1e3a8a' }, // In core activity / Participating
  { r: 100, fill: '#2563eb', textFill: '#ffffff' }, // Facilitating / Promoting
  { r:  55, fill: '#1e3a8a', textFill: '#ffffff' }, // Accompanying / Helping (innermost)
];

export type AlignedRingContent = { single?: AlignedLabel; right?: AlignedLabel; left?: AlignedLabel };

const ATOP = -Math.PI / 2, ARIGHT = 0, ALEFT = Math.PI;
function arcPoint(r: number, angle: number): [number, number] {
  return [ACX + r * Math.cos(angle), ACY + r * Math.sin(angle)];
}

export default function AlignedConcentricDiagram({ rings, residing }: { rings: AlignedRingContent[]; residing?: AlignedLabel }) {
  const cx = ACX, cy = ACY;
  const outerMid = (ARINGS[0].r + ARINGS[1].r) / 2;
  const [oLeftX, oLeftY] = arcPoint(outerMid, ALEFT);
  const [oRightX, oRightY] = arcPoint(outerMid, ARIGHT);
  return (
    <svg viewBox="0 0 440 480" style={{ width: '100%', display: 'block' }}>
      {ARINGS.map((r, i) => (
        <circle key={i} cx={cx} cy={cy} r={r.r} fill={r.fill} stroke="white" strokeWidth={1.5} />
      ))}
      {/* Dashed vertical line through the inner 3 rings only; stops before the outer "In conversation" ring. */}
      <line x1={cx} y1={cy - ARINGS[1].r} x2={cx} y2={cy + ARINGS[1].r} stroke="white" strokeWidth={1.5} strokeDasharray="6 5" />

      {/* Residing — outside all circles; a place's page has none (#494) */}
      {residing && <text x={cx} y={28} textAnchor="middle" fontSize={13} fontWeight={400} fill="#2d3748"
        onClick={residing.onClick} style={residing.onClick ? { cursor: 'pointer' } : undefined}>
        <tspan fontWeight={700}>{formatValue(residing)}</tspan> {residing.label}
      </text>}

      <defs>
        <path id="aligned-arc-outer" fill="none" d={`M ${oLeftX},${oLeftY} A ${outerMid},${outerMid} 0 0,1 ${oRightX},${oRightY}`} />
      </defs>

      {/* Outer ring: single label curving across the top of its band */}
      {rings[0]?.single && (
        <text fontSize={12} fontWeight={400} fill={ARINGS[0].textFill} dominantBaseline="middle"
          onClick={rings[0].single.onClick} style={rings[0].single.onClick ? { cursor: 'pointer' } : undefined}>
          <textPath href="#aligned-arc-outer" startOffset="50%" textAnchor="middle">
            <tspan fontWeight={700}>{formatValue(rings[0].single)}</tspan> {rings[0].single.label}
          </textPath>
        </text>
      )}

      {/* Rings 1-2: right/left labels curving across the top of each band (toward the right/left edges) */}
      {[1, 2].map(i => {
        const outerR = ARINGS[i].r, innerR = ARINGS[i + 1].r;
        const mid = (outerR + innerR) / 2;
        const [topX, topY] = arcPoint(mid, ATOP);
        const [rightX, rightY] = arcPoint(mid, ARIGHT);
        const [leftX, leftY] = arcPoint(mid, ALEFT);
        const idR = `aligned-arc-r-${i}`, idL = `aligned-arc-l-${i}`;
        const ring = rings[i];
        if (!ring) return null;
        return (
          <g key={i}>
            <defs>
              <path id={idR} fill="none" d={`M ${topX},${topY} A ${mid},${mid} 0 0,1 ${rightX},${rightY}`} />
              <path id={idL} fill="none" d={`M ${leftX},${leftY} A ${mid},${mid} 0 0,1 ${topX},${topY}`} />
            </defs>
            {ring.right && (
              <text fontSize={11} fontWeight={400} fill={ARINGS[i].textFill} dominantBaseline="middle"
                onClick={ring.right.onClick} style={ring.right.onClick ? { cursor: 'pointer' } : undefined}>
                <textPath href={`#${idR}`} startOffset="50%" textAnchor="middle"><tspan fontWeight={700}>{formatValue(ring.right)}</tspan> {ring.right.label}</textPath>
              </text>
            )}
            {ring.left && (
              <text fontSize={11} fontWeight={400} fill={ARINGS[i].textFill} dominantBaseline="middle"
                onClick={ring.left.onClick} style={ring.left.onClick ? { cursor: 'pointer' } : undefined}>
                <textPath href={`#${idL}`} startOffset="50%" textAnchor="middle"><tspan fontWeight={700}>{formatValue(ring.left)}</tspan> {ring.left.label}</textPath>
              </text>
            )}
          </g>
        );
      })}

      {/* Ring 3 (innermost): too small to curve long words legibly — use vertical text instead. */}
      {rings[3] && (() => {
        const vx = ARINGS[3].r * 0.45;
        const ring = rings[3];
        return (
          <g>
            {ring.right && (
              <g transform={`rotate(-90 ${cx + vx} ${cy})`} onClick={ring.right.onClick} style={ring.right.onClick ? { cursor: 'pointer' } : undefined}>
                <text x={cx + vx} y={cy} textAnchor="middle" dominantBaseline="middle" fontSize={11} fontWeight={400} fill={ARINGS[3].textFill}
                  textDecoration={ring.right.onClick ? 'underline' : undefined}>
                  <tspan fontWeight={700}>{formatValue(ring.right)}</tspan> {ring.right.label}
                </text>
              </g>
            )}
            {ring.left && (
              <g transform={`rotate(-90 ${cx - vx} ${cy})`} onClick={ring.left.onClick} style={ring.left.onClick ? { cursor: 'pointer' } : undefined}>
                <text x={cx - vx} y={cy} textAnchor="middle" dominantBaseline="middle" fontSize={11} fontWeight={400} fill={ARINGS[3].textFill}
                  textDecoration={ring.left.onClick ? 'underline' : undefined}>
                  <tspan fontWeight={700}>{formatValue(ring.left)}</tspan> {ring.left.label}
                </text>
              </g>
            )}
          </g>
        );
      })()}
    </svg>
  );
}
