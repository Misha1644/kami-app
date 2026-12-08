// Пейзаж под картой тем (как в Tutto): поляна с тропинкой через узлы, деревья, кусты, цветы.
// Зимой (если не выключено в профиле) — снежная поляна: ёлки в снегу и сугробы.
// Украшения ставятся по ту сторону тропинки, где нет узла, — не налезают на кнопки и подписи.
// Рисуется за узлами и не ловит нажатия.
import { memo } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

const MEADOW = {
  bg: ['#E4F5D8', '#CBEABB'],
  trail: { edge: 'rgba(30,60,20,0.12)', fill: '#EEDFB4', dots: '#D9C48E' },
  shadow: 'rgba(30,60,20,0.12)',
  big: [['tree', 0.55], ['pine', 0.15], ['bush', 0.3]],
  small: [['flower', 0.45], ['grass', 0.3], ['rock', 0.25]],
  edge: 'grass',
  edgeEvery: 90,
  colors: { trunk: '#8B5E3C', leaf0: '#4CA554', leaf1: '#5DBB63', leaf2: '#8AD883', bush: '#55AE5A', grass: '#5FB65E', rock: '#B9B9AA', snow: '#FFFFFF', snowShade: '#D6E6F2' },
  accents: ['#FF8FA3', '#FFD23F', '#B28DFF', '#FFFFFF'],
};

const WINTER = {
  bg: ['#F1F7FC', '#DCEAF6'],
  trail: { edge: 'rgba(40,70,110,0.12)', fill: '#FFFFFF', dots: '#C7D9EA' },
  shadow: 'rgba(40,70,110,0.12)',
  big: [['pine', 0.85], ['bush', 0.15]],
  small: [['drift', 0.6], ['rock', 0.4]],
  edge: 'drift',
  edgeEvery: 140,
  colors: { trunk: '#7A5236', leaf0: '#24664A', leaf1: '#2E7D5B', leaf2: '#3C9470', bush: '#2E7D5B', grass: '#2E7D5B', rock: '#AEB9C4', snow: '#FFFFFF', snowShade: '#C9DCEC' },
  accents: [],
};

// Детерминированный «случайный» генератор: пейзаж не прыгает при каждой отрисовке.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashKey(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return h >>> 0;
}

function pickWeighted(list, r) {
  const total = list.reduce((a, [, w]) => a + w, 0);
  let v = r() * total;
  for (const [k, w] of list) {
    v -= w;
    if (v <= 0) return k;
  }
  return list[0][0];
}

// У каждого узла — крупный предмет и мелочи на свободной стороне, плюс мелочь по краям.
function layout(points, width, height, w, seed) {
  const r = rng(seed);
  const items = [];
  const clampX = (x) => Math.max(18, Math.min(width - 18, x));
  const accent = () => w.accents[Math.floor(r() * w.accents.length)] || '#FFFFFF';
  const add = (kind, x, y, s) => items.push({ kind, x: clampX(x), y, s, color: accent() });

  points.forEach((pt) => {
    const sides = pt.offset > 0.05 ? [-1] : pt.offset < -0.05 ? [1] : [-1, 1];
    for (const side of sides) {
      const room = side < 0 ? pt.x - 80 : width - pt.x - 80; // подпись узла занимает ~±75 px
      if (room < 28) continue;
      const bx = side < 0 ? pt.x - 80 - room / 2 : pt.x + 80 + room / 2;
      const by = pt.y + 22 + (r() - 0.5) * 24;
      const s = Math.min(64, Math.max(36, room * 0.6)) * (0.85 + r() * 0.3);
      add(pickWeighted(w.big, r), bx + (r() - 0.5) * room * 0.25, by, s);
      if (room > 100) add(pickWeighted(w.big, r), bx - side * (s * 0.55), by - 46 - r() * 16, s * 0.7);
      const extras = room > 70 ? 3 : 1;
      for (let k = 0; k < extras; k++) add(pickWeighted(w.small, r), bx + (r() - 0.5) * Math.min(room, 120), by + 10 + (r() - 0.3) * 60, s * (0.32 + r() * 0.2));
    }
  });

  const n = Math.round(height / w.edgeEvery);
  for (let i = 0; i < n; i++) {
    const left = r() < 0.5;
    add(w.edge, left ? 14 + r() * 26 : width - 14 - r() * 26, 30 + r() * (height - 40), 16 + r() * 10);
  }
  return items.sort((a, b) => a.y - b.y);
}

// Тропинка через центры узлов: плавные изгибы.
function trailPath(points) {
  if (points.length < 2) return '';
  let d = `M${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const dy = (b.y - a.y) / 2;
    d += ` C${a.x} ${a.y + dy} ${b.x} ${b.y - dy} ${b.x} ${b.y}`;
  }
  return d;
}

/* ——— Детали. (x, y) — где предмет стоит на земле; s — размер. ——— */

const shadow = ({ x, y, s, w }, k = 0.9) => <Ellipse cx={x} cy={y} rx={(s * k) / 2} ry={(s * k) / 7} fill={w.shadow} />;

function RoundTree(p) {
  const { x, y, s, w } = p;
  const c = w.colors;
  return (
    <G>
      {shadow(p)}
      <Rect x={x - s * 0.07} y={y - s * 0.48} width={s * 0.14} height={s * 0.48} rx={s * 0.05} fill={c.trunk} />
      <Circle cx={x - s * 0.22} cy={y - s * 0.55} r={s * 0.27} fill={c.leaf0} />
      <Circle cx={x + s * 0.22} cy={y - s * 0.55} r={s * 0.27} fill={c.leaf0} />
      <Circle cx={x} cy={y - s * 0.78} r={s * 0.36} fill={c.leaf1} />
      <Circle cx={x - s * 0.1} cy={y - s * 0.9} r={s * 0.12} fill={c.leaf2} />
    </G>
  );
}

function Pine(p) {
  const { x, y, s, w, snowy } = p;
  const c = w.colors;
  const tier = (top, bottom, half) => `M${x} ${y - s * top} L${x + s * half} ${y - s * bottom} L${x - s * half} ${y - s * bottom} Z`;
  const cap = (top, half) =>
    `M${x} ${y - s * top} L${x + s * half * 0.55} ${y - s * (top - 0.2)} Q${x} ${y - s * (top - 0.13)} ${x - s * half * 0.55} ${y - s * (top - 0.2)} Z`;
  return (
    <G>
      {shadow(p, 0.8)}
      <Rect x={x - s * 0.06} y={y - s * 0.22} width={s * 0.12} height={s * 0.22} fill={c.trunk} />
      <Path d={tier(0.62, 0.18, 0.38)} fill={c.leaf0} />
      <Path d={tier(0.86, 0.42, 0.3)} fill={c.leaf1} />
      <Path d={tier(1.08, 0.66, 0.22)} fill={c.leaf2} />
      {snowy ? (
        <G>
          <Path d={cap(1.08, 0.22)} fill={c.snow} />
          <Path d={cap(0.86, 0.3)} fill={c.snow} />
          <Path d={cap(0.62, 0.38)} fill={c.snow} />
        </G>
      ) : null}
    </G>
  );
}

function Bush(p) {
  const { x, y, s, w, snowy } = p;
  const c = w.colors;
  return (
    <G>
      {shadow(p, 1)}
      <Circle cx={x - s * 0.25} cy={y - s * 0.18} r={s * 0.24} fill={c.bush} />
      <Circle cx={x + s * 0.25} cy={y - s * 0.18} r={s * 0.24} fill={c.bush} />
      <Circle cx={x} cy={y - s * 0.3} r={s * 0.3} fill={c.leaf1} />
      {snowy ? <Ellipse cx={x} cy={y - s * 0.52} rx={s * 0.26} ry={s * 0.1} fill={c.snow} /> : <Circle cx={x - s * 0.08} cy={y - s * 0.42} r={s * 0.08} fill={c.leaf2} />}
    </G>
  );
}

function Flower({ x, y, s, w, color }) {
  const r = s * 0.13;
  const cy = y - s * 0.5;
  return (
    <G>
      <Path d={`M${x} ${y} L${x} ${cy}`} stroke={w.colors.grass} strokeWidth={Math.max(1.5, s * 0.06)} strokeLinecap="round" />
      {[0, 72, 144, 216, 288].map((a) => (
        <Circle key={a} cx={x + Math.cos((a * Math.PI) / 180) * r} cy={cy + Math.sin((a * Math.PI) / 180) * r} r={r * 0.85} fill={color} />
      ))}
      <Circle cx={x} cy={cy} r={r * 0.7} fill="#FFC23D" />
    </G>
  );
}

function Grass({ x, y, s, w }) {
  return (
    <Path
      d={`M${x - s * 0.3} ${y} Q${x - s * 0.32} ${y - s * 0.3} ${x - s * 0.45} ${y - s * 0.45} M${x} ${y} Q${x} ${y - s * 0.35} ${x + s * 0.05} ${y - s * 0.6} M${x + s * 0.3} ${y} Q${x + s * 0.32} ${y - s * 0.3} ${x + s * 0.48} ${y - s * 0.42}`}
      stroke={w.colors.grass}
      strokeWidth={Math.max(1.5, s * 0.08)}
      strokeLinecap="round"
      fill="none"
    />
  );
}

function Rock({ x, y, s, w, snowy }) {
  return (
    <G>
      <Ellipse cx={x} cy={y - s * 0.15} rx={s * 0.4} ry={s * 0.22} fill={w.colors.rock} />
      <Ellipse cx={x - s * 0.1} cy={y - s * 0.24} rx={s * 0.14} ry={s * 0.06} fill="rgba(255,255,255,0.18)" />
      {snowy ? <Ellipse cx={x - s * 0.05} cy={y - s * 0.3} rx={s * 0.26} ry={s * 0.09} fill={w.colors.snow} /> : null}
    </G>
  );
}

function Drift({ x, y, s, w }) {
  return (
    <G>
      <Ellipse cx={x + s * 0.05} cy={y + s * 0.02} rx={s * 0.62} ry={s * 0.2} fill={w.colors.snowShade} />
      <Ellipse cx={x - s * 0.2} cy={y - s * 0.08} rx={s * 0.38} ry={s * 0.2} fill={w.colors.snow} />
      <Ellipse cx={x + s * 0.22} cy={y - s * 0.04} rx={s * 0.42} ry={s * 0.16} fill={w.colors.snow} />
    </G>
  );
}

const DRAW = { tree: RoundTree, pine: Pine, bush: Bush, flower: Flower, grass: Grass, rock: Rock, drift: Drift };

// winter — зимняя поляна; points — центры узлов в координатах поляны.
const MapScenery = memo(function MapScenery({ width, height, points, winter, seed }) {
  if (width <= 0 || height <= 0) return null;
  const w = winter ? WINTER : MEADOW;
  const items = layout(points, width, height, w, seed);
  const trail = trailPath(points);
  const id = `bg${winter ? 'w' : 'm'}${seed}`;
  const tw = 24;
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={w.bg[0]} />
          <Stop offset="1" stopColor={w.bg[1]} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={width} height={height} fill={`url(#${id})`} />
      {trail ? (
        <G>
          <Path d={trail} stroke={w.trail.edge} strokeWidth={tw * 1.25} strokeLinecap="round" fill="none" />
          <Path d={trail} stroke={w.trail.fill} strokeWidth={tw} strokeLinecap="round" fill="none" />
          <Path d={trail} stroke={w.trail.dots} strokeWidth={tw * 0.2} strokeLinecap="round" strokeDasharray={`1 ${tw * 0.66}`} fill="none" />
        </G>
      ) : null}
      {items.map((it, i) => {
        const Draw = DRAW[it.kind];
        return <G key={i}><Draw x={it.x} y={it.y} s={it.s} w={w} color={it.color} snowy={!!winter} /></G>;
      })}
    </Svg>
  );
});

export default MapScenery;
