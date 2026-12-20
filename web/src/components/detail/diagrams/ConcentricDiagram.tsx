import { formatValue, type AlignedLabel } from '../../ConcentricRainbow';

// Bounding box centered in 540×310 viewBox (70px h-margin, 55px v-margin each side).
// textY = top of ring at tx + 16, where top = cy - ry×√(1−((tx−cx)/rx)²)
// This places each label at a consistent distance below the ring's upper arc at its text x.
// 5 rings evenly spaced: rx 200→40 (step 40), ry 100→20 (step 20), cx 270→170 (step 25), cy 155→195 (step 10).
const ALL_RINGS = [
  { cx: 270, cy: 155, rx: 200, ry: 100, fill: '#dbeafe', textFill: '#1e3a8a', tx: 286, textY:  71 },
  { cx: 245, cy: 165, rx: 160, ry:  80, fill: '#93c5fd', textFill: '#1e3a8a', tx: 261, textY: 101 },
  { cx: 220, cy: 175, rx: 120, ry:  60, fill: '#60a5fa', textFill: '#1e3a8a', tx: 236, textY: 132 },
  { cx: 195, cy: 185, rx:  80, ry:  40, fill: '#2563eb', textFill: '#ffffff', tx: 211, textY: 162 },
  { cx: 170, cy: 195, rx:  40, ry:  20, fill: '#1e3a8a', textFill: '#ffffff', tx: 186, textY: 193 },
];

export default function ConcentricDiagram({ data }: { data: AlignedLabel[] }) {
  // Without Residing (a place's page, #494) the outermost ring is left out.
  const RINGS = ALL_RINGS.slice(ALL_RINGS.length - data.length);
  return (
    <svg viewBox="0 0 540 310" style={{ width: '100%', display: 'block' }}>
      {RINGS.map((r, i) => (
        <ellipse
          key={i}
          cx={r.cx} cy={r.cy} rx={r.rx} ry={r.ry}
          fill={r.fill} stroke="white" strokeWidth={1.5}
          onClick={data[i].onClick}
          style={data[i].onClick ? { cursor: 'pointer' } : undefined}
        />
      ))}
      {RINGS.map((r, i) => (
        <text
          key={i}
          x={r.tx} y={r.textY}
          textAnchor="start" fontSize={12} fontWeight={400} fill={r.textFill}
          onClick={data[i].onClick}
          style={data[i].onClick ? { cursor: 'pointer' } : undefined}
          textDecoration={data[i].onClick ? 'underline' : undefined}
        >
          <tspan fontWeight={700}>{formatValue(data[i])}</tspan> {data[i].label}
        </text>
      ))}
    </svg>
  );
}
