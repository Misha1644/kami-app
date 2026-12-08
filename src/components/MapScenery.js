// Пейзаж под картой тем (перенесён из Tutto): фон мира, тропинка через узлы и украшения.
// Миры: поляна (зимой — снег и ёлки), космос, чужая планета, пустыня, морское дно, кристальная пещера.
// Украшения ставятся по ту сторону тропинки, где нет узла, — не налезают на кнопки и подписи.
// Рисуется за узлами и не ловит нажатия. preview — маленькая плитка мира для выбора в профиле.
import { memo } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
const MEADOW = (dark) => ({
    bg: dark ? ['#183524', '#11281B'] : ['#E4F5D8', '#CBEABB'],
    trail: dark ? { edge: 'rgba(0,0,0,0.25)', fill: '#3B3626', dots: '#544B33' } : { edge: 'rgba(30,60,20,0.12)', fill: '#EEDFB4', dots: '#D9C48E' },
    shadow: dark ? 'rgba(0,0,0,0.25)' : 'rgba(30,60,20,0.12)',
    big: [['tree', 0.55], ['pine', 0.15], ['bush', 0.3]],
    small: [['flower', 0.45], ['grass', 0.3], ['rock', 0.25]],
    edge: 'grass',
    edgeEvery: 90,
    colors: dark
        ? { trunk: '#5E3F28', leaf0: '#276C3A', leaf1: '#2F7D44', leaf2: '#46A060', bush: '#2B7140', grass: '#2F7A43', rock: '#4D5A50', snow: '#E6EEF6', snowShade: '#9FB4C8' }
        : { trunk: '#8B5E3C', leaf0: '#4CA554', leaf1: '#5DBB63', leaf2: '#8AD883', bush: '#55AE5A', grass: '#5FB65E', rock: '#B9B9AA', snow: '#FFFFFF', snowShade: '#D6E6F2' },
    accents: dark ? ['#D06F86', '#D3AE3A', '#9474D2', '#DADADA'] : ['#FF8FA3', '#FFD23F', '#B28DFF', '#FFFFFF'],
});
const WINTER = (dark) => ({
    bg: dark ? ['#1C2838', '#141E2C'] : ['#F1F7FC', '#DCEAF6'],
    trail: dark ? { edge: 'rgba(0,0,0,0.3)', fill: '#2B3B52', dots: '#3E5372' } : { edge: 'rgba(40,70,110,0.12)', fill: '#FFFFFF', dots: '#C7D9EA' },
    shadow: dark ? 'rgba(0,0,0,0.3)' : 'rgba(40,70,110,0.12)',
    big: [['pine', 0.85], ['bush', 0.15]],
    small: [['drift', 0.6], ['rock', 0.4]],
    edge: 'drift',
    edgeEvery: 140,
    colors: dark
        ? { trunk: '#5A3D29', leaf0: '#184835', leaf1: '#1F5A43', leaf2: '#2A7055', bush: '#1F5A43', grass: '#1F5A43', rock: '#4B5868', snow: '#E3ECF5', snowShade: '#8EA5BC' }
        : { trunk: '#7A5236', leaf0: '#24664A', leaf1: '#2E7D5B', leaf2: '#3C9470', bush: '#2E7D5B', grass: '#2E7D5B', rock: '#AEB9C4', snow: '#FFFFFF', snowShade: '#C9DCEC' },
    accents: [],
});
/** Космос всегда тёмный — так он и выглядит, при любой теме. */
const SPACE = {
    bg: ['#0E1030', '#1C1450'],
    trail: { edge: 'rgba(124,108,255,0.22)', fill: 'rgba(170,160,255,0.24)', dots: '#FFFFFF', glow: true },
    shadow: 'rgba(0,0,0,0)',
    big: [['planet', 0.5], ['moon', 0.25], ['rocket', 0.25]],
    small: [['star', 0.6], ['comet', 0.2], ['planet', 0.2]],
    edge: 'star',
    edgeEvery: 70,
    stars: 60,
    colors: { ring: '#FFD9A8', moon: '#D9DCEB', crater: '#B5B9CF', rocket: '#F2F4FF', window: '#5CC8FF', fin: '#FF6B6B', flame: '#FFB547' },
    accents: ['#FF8A65', '#7C6CFF', '#4FC3F7', '#FFD166', '#F06292', '#66E3A1'],
};
const ALIEN = {
    bg: ['#2A0F45', '#5A1E6E'],
    trail: { edge: 'rgba(0,0,0,0.25)', fill: '#3E8F8A', dots: '#9CFFF0', glow: true },
    shadow: 'rgba(0,0,0,0.3)',
    big: [['shroom', 0.45], ['ufo', 0.2], ['crystal', 0.35]],
    small: [['crater', 0.4], ['sprout', 0.35], ['star', 0.25]],
    edge: 'sprout',
    edgeEvery: 90,
    stars: 25,
    colors: { stalk: '#B98CE0', cap0: '#3DF5C4', cap1: '#FF5FD2', crater: '#3D1660', craterRim: '#7A3A9A', ufo: '#C9D3E6', dome: '#7CF5FF', beam: 'rgba(124,245,255,0.18)', sprout: '#5BFFB5', crystal: '#7CF5FF', crystal2: '#C77DFF' },
    accents: ['#FFD166', '#7CF5FF', '#FF5FD2'],
};
const DESERT = (dark) => ({
    bg: dark ? ['#3A2A16', '#2B1E10'] : ['#FBEBC6', '#F0CF8E'],
    trail: dark ? { edge: 'rgba(0,0,0,0.25)', fill: '#5A4122', dots: '#7A5A30' } : { edge: 'rgba(120,80,20,0.15)', fill: '#E9C27A', dots: '#C99A4E' },
    shadow: dark ? 'rgba(0,0,0,0.3)' : 'rgba(120,80,20,0.15)',
    big: [['cactus', 0.45], ['palm', 0.35], ['pyramid', 0.2]],
    small: [['rock', 0.4], ['cactus', 0.25], ['dune', 0.35]],
    edge: 'dune',
    edgeEvery: 110,
    colors: dark
        ? { cactus: '#3F7D4A', cactusLight: '#55995F', trunk: '#6B4A2A', leaf: '#3F7D4A', pyramid: '#A9824A', pyramidShade: '#7C5E33', rock: '#6E5A44', dune: '#4A3620', grass: '#3F7D4A', snow: '#FFFFFF' }
        : { cactus: '#4E9E5B', cactusLight: '#6CBF77', trunk: '#9A6A3A', leaf: '#4E9E5B', pyramid: '#E2B66A', pyramidShade: '#C4954A', rock: '#C9A57A', dune: '#E8C47F', grass: '#4E9E5B', snow: '#FFFFFF' },
    accents: ['#FF6B8A', '#FFD23F'],
});
const SEA = (dark) => ({
    bg: dark ? ['#0B3552', '#061A2B'] : ['#BFE9F8', '#5DB6DD'],
    trail: dark ? { edge: 'rgba(0,0,0,0.25)', fill: '#3E4A45', dots: '#59665E' } : { edge: 'rgba(0,60,90,0.15)', fill: '#F3E2B3', dots: '#D8C189' },
    shadow: 'rgba(0,30,60,0.18)',
    big: [['weed', 0.4], ['coralTree', 0.4], ['fish', 0.2]],
    small: [['shell', 0.3], ['bubbles', 0.35], ['starfish', 0.2], ['fish', 0.15]],
    edge: 'bubbles',
    edgeEvery: 100,
    colors: dark
        ? { weed: '#1F7A5A', weed2: '#2A9A70', shell: '#C9B8A8', bubble: 'rgba(200,235,255,0.5)', eye: '#0B1A2A' }
        : { weed: '#2E9E6E', weed2: '#45C08A', shell: '#FFE3D3', bubble: 'rgba(255,255,255,0.75)', eye: '#0B1A2A' },
    accents: dark ? ['#E0607E', '#E8A23C', '#9C7BE0', '#4FC3C8'] : ['#FF6F91', '#FFB347', '#B28DFF', '#4ED6C9'],
});
const CRYSTAL = {
    bg: ['#1A1030', '#0D0818'],
    trail: { edge: 'rgba(0,0,0,0.3)', fill: 'rgba(160,120,255,0.25)', dots: '#E9D5FF', glow: true },
    shadow: 'rgba(0,0,0,0.35)',
    big: [['crystal', 0.6], ['glowShroom', 0.4]],
    small: [['gem', 0.5], ['star', 0.25], ['rock', 0.25]],
    edge: 'gem',
    edgeEvery: 100,
    stars: 18,
    colors: { crystal: '#B78CFF', crystal2: '#6FE3FF', rock: '#2C2340', stalk: '#D8C9FF', cap0: '#6FE3FF', cap1: '#FF8AD8', snow: '#FFFFFF' },
    accents: ['#B78CFF', '#6FE3FF', '#FF8AD8', '#9CFFB8'],
};
// Свои миры Ками (не из Tutto): апельсиновая роща Валенсии и пляж.
const ORCHARD = (dark) => ({
    bg: dark ? ['#1F3020', '#162416'] : ['#F1F6D6', '#DDEBB4'],
    trail: dark ? { edge: 'rgba(0,0,0,0.25)', fill: '#5A3E2A', dots: '#76533A' } : { edge: 'rgba(120,70,30,0.15)', fill: '#E9C49B', dots: '#CFA273' },
    shadow: dark ? 'rgba(0,0,0,0.28)' : 'rgba(80,60,20,0.14)',
    big: [['orangeTree', 0.7], ['bush', 0.15], ['crate', 0.15]],
    small: [['flower', 0.4], ['fallenOrange', 0.3], ['grass', 0.3]],
    edge: 'grass',
    edgeEvery: 100,
    colors: dark
        ? { trunk: '#5E3F28', leaf0: '#245E33', leaf1: '#2E7340', leaf2: '#3E8C52', bush: '#2B6B3B', grass: '#2F7A43', rock: '#4D5A50', orange: '#E08A1E', orangeHi: '#F2B25A', crate: '#7A5230', crateDark: '#5A3B22', snow: '#FFFFFF', snowShade: '#D6E6F2' }
        : { trunk: '#8B5E3C', leaf0: '#3E9A4E', leaf1: '#4FB05E', leaf2: '#7ACB72', bush: '#4FA556', grass: '#6BB65E', rock: '#B9B9AA', orange: '#F7931E', orangeHi: '#FFC266', crate: '#C08A55', crateDark: '#94653A', snow: '#FFFFFF', snowShade: '#D6E6F2' },
    accents: ['#FFFFFF', '#FFF4D6', '#FFE08A'],
});
const BEACH = (dark) => ({
    bg: dark ? ['#2B2A3E', '#3A3348'] : ['#FFF3D6', '#F6DCA6'],
    trail: dark ? { edge: 'rgba(0,0,0,0.3)', fill: '#6B5238', dots: '#86684A' } : { edge: 'rgba(120,80,30,0.16)', fill: '#D9AE77', dots: '#B9884F' },
    shadow: dark ? 'rgba(0,0,0,0.3)' : 'rgba(120,80,20,0.14)',
    big: [['umbrella', 0.45], ['palm', 0.35], ['castle', 0.2]],
    small: [['shell', 0.3], ['starfish', 0.3], ['ball', 0.4]],
    edge: 'shell',
    edgeEvery: 110,
    colors: dark
        ? { trunk: '#6B4A2A', leaf: '#3F7D4A', shell: '#D9C2B2', sand: '#B89A6A', sandDark: '#8F7448', pole: '#D8D8D8' }
        : { trunk: '#9A6A3A', leaf: '#4E9E5B', shell: '#FFE3D3', sand: '#E8C384', sandDark: '#C99B55', pole: '#FFFFFF' },
    accents: ['#FF6B6B', '#4FA3F7', '#FFD23F', '#FF8FC8', '#3CC79A'],
});
function worldOf(kind, dark) {
    switch (kind) {
        case 'winter':
            return WINTER(dark);
        case 'space':
            return SPACE;
        case 'alien':
            return ALIEN;
        case 'desert':
            return DESERT(dark);
        case 'sea':
            return SEA(dark);
        case 'crystal':
            return CRYSTAL;
        case 'orchard':
            return ORCHARD(dark);
        case 'beach':
            return BEACH(dark);
        default:
            return MEADOW(dark);
    }
}
/** Детерминированный «случайный» генератор: пейзаж не прыгает при каждой отрисовке. */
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
    for (let i = 0; i < key.length; i++)
        h = Math.imul(h ^ key.charCodeAt(i), 16777619);
    return h >>> 0;
}
function pickWeighted(list, r) {
    const total = list.reduce((a, [, w]) => a + w, 0);
    let v = r() * total;
    for (const [k, w] of list) {
        v -= w;
        if (v <= 0)
            return k;
    }
    return list[0][0];
}
/** Что и где стоит: у каждого узла — крупный предмет и мелочи на свободной стороне, плюс мелочь по краям. */
function layout(points, width, height, w, seed) {
    const r = rng(seed);
    const items = [];
    const clampX = (x) => Math.max(18, Math.min(width - 18, x));
    const accent = () => w.accents[Math.floor(r() * w.accents.length)] ?? '#FFFFFF';
    const add = (kind, x, y, s) => items.push({ kind, x: clampX(x), y, s, color: accent(), flip: r() < 0.5 });
    points.forEach((pt) => {
        const sides = pt.offset > 0.05 ? [-1] : pt.offset < -0.05 ? [1] : [-1, 1];
        for (const side of sides) {
            const room = side < 0 ? pt.x - 80 : width - pt.x - 80; // подпись узла занимает ~±75 px
            if (room < 28)
                continue;
            const bx = side < 0 ? pt.x - 80 - room / 2 : pt.x + 80 + room / 2;
            const by = pt.y + 22 + (r() - 0.5) * 24;
            const s = Math.min(64, Math.max(36, room * 0.6)) * (0.85 + r() * 0.3);
            add(pickWeighted(w.big, r), bx + (r() - 0.5) * room * 0.25, by, s);
            if (room > 100)
                add(pickWeighted(w.big, r), bx - side * (s * 0.55), by - 46 - r() * 16, s * 0.7);
            const extras = room > 70 ? 3 : 1;
            for (let k = 0; k < extras; k++)
                add(pickWeighted(w.small, r), bx + (r() - 0.5) * Math.min(room, 120), by + 10 + (r() - 0.3) * 60, s * (0.32 + r() * 0.2));
        }
    });
    const n = Math.round(height / w.edgeEvery);
    for (let i = 0; i < n; i++) {
        const left = r() < 0.5;
        add(w.edge, left ? 14 + r() * 26 : width - 14 - r() * 26, 30 + r() * (height - 40), 16 + r() * 10);
    }
    return items.sort((a, b) => a.y - b.y);
}
/** Образец мира для плитки в «Оформлении»: короткая тропинка и несколько предметов. */
function layoutPreview(width, height, w, seed) {
    const r = rng(seed);
    const accent = () => w.accents[Math.floor(r() * w.accents.length)] ?? '#FFFFFF';
    const s = Math.min(width, height) * 0.5;
    const big2 = w.big[1]?.[0] ?? w.big[0][0];
    const small2 = w.small[1]?.[0] ?? w.small[0][0];
    const items = [
        { kind: w.big[0][0], x: width * 0.24, y: height * 0.58, s, color: accent(), flip: false },
        { kind: big2, x: width * 0.8, y: height * 0.96, s: s * 0.8, color: accent(), flip: true },
        { kind: w.small[0][0], x: width * 0.8, y: height * 0.4, s: s * 0.5, color: accent(), flip: false },
        { kind: small2, x: width * 0.2, y: height * 0.97, s: s * 0.42, color: accent(), flip: true },
    ];
    const points = [
        { x: width * 0.56, y: -10, offset: 0 },
        { x: width * 0.46, y: height * 0.5, offset: 0 },
        { x: width * 0.56, y: height + 10, offset: 0 },
    ];
    return { items: items.sort((a, b) => a.y - b.y), points };
}
/** Тропинка через центры узлов: плавные изгибы. */
function trailPath(points) {
    if (points.length < 2)
        return '';
    let d = `M${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        const dy = (b.y - a.y) / 2;
        d += ` C${a.x} ${a.y + dy} ${b.x} ${b.y - dy} ${b.x} ${b.y}`;
    }
    return d;
}
const shadow = ({ x, y, s, w }, k = 0.9) => <Ellipse cx={x} cy={y} rx={(s * k) / 2} ry={(s * k) / 7} fill={w.shadow}/>;
function RoundTree(p) {
    const { x, y, s, w } = p;
    const c = w.colors;
    return (<G>
      {shadow(p)}
      <Rect x={x - s * 0.07} y={y - s * 0.48} width={s * 0.14} height={s * 0.48} rx={s * 0.05} fill={c.trunk}/>
      <Circle cx={x - s * 0.22} cy={y - s * 0.55} r={s * 0.27} fill={c.leaf0}/>
      <Circle cx={x + s * 0.22} cy={y - s * 0.55} r={s * 0.27} fill={c.leaf0}/>
      <Circle cx={x} cy={y - s * 0.78} r={s * 0.36} fill={c.leaf1}/>
      <Circle cx={x - s * 0.1} cy={y - s * 0.9} r={s * 0.12} fill={c.leaf2}/>
    </G>);
}
function Pine(p) {
    const { x, y, s, w, snowy } = p;
    const c = w.colors;
    const tier = (top, bottom, half) => `M${x} ${y - s * top} L${x + s * half} ${y - s * bottom} L${x - s * half} ${y - s * bottom} Z`;
    const cap = (top, half) => `M${x} ${y - s * top} L${x + s * half * 0.55} ${y - s * (top - 0.2)} Q${x} ${y - s * (top - 0.13)} ${x - s * half * 0.55} ${y - s * (top - 0.2)} Z`;
    return (<G>
      {shadow(p, 0.8)}
      <Rect x={x - s * 0.06} y={y - s * 0.22} width={s * 0.12} height={s * 0.22} fill={c.trunk}/>
      <Path d={tier(0.62, 0.18, 0.38)} fill={c.leaf0}/>
      <Path d={tier(0.86, 0.42, 0.3)} fill={c.leaf1}/>
      <Path d={tier(1.08, 0.66, 0.22)} fill={c.leaf2}/>
      {snowy ? (<G>
          <Path d={cap(1.08, 0.22)} fill={c.snow}/>
          <Path d={cap(0.86, 0.3)} fill={c.snow}/>
          <Path d={cap(0.62, 0.38)} fill={c.snow}/>
        </G>) : null}
    </G>);
}
function Bush(p) {
    const { x, y, s, w, snowy } = p;
    const c = w.colors;
    return (<G>
      {shadow(p, 1)}
      <Circle cx={x - s * 0.25} cy={y - s * 0.18} r={s * 0.24} fill={c.bush}/>
      <Circle cx={x + s * 0.25} cy={y - s * 0.18} r={s * 0.24} fill={c.bush}/>
      <Circle cx={x} cy={y - s * 0.3} r={s * 0.3} fill={c.leaf1}/>
      {snowy ? <Ellipse cx={x} cy={y - s * 0.52} rx={s * 0.26} ry={s * 0.1} fill={c.snow}/> : <Circle cx={x - s * 0.08} cy={y - s * 0.42} r={s * 0.08} fill={c.leaf2}/>}
    </G>);
}
function Flower({ x, y, s, w, color }) {
    const r = s * 0.13;
    const cy = y - s * 0.5;
    return (<G>
      <Path d={`M${x} ${y} L${x} ${cy}`} stroke={w.colors.grass} strokeWidth={Math.max(1.5, s * 0.06)} strokeLinecap="round"/>
      {[0, 72, 144, 216, 288].map((a) => (<Circle key={a} cx={x + Math.cos((a * Math.PI) / 180) * r} cy={cy + Math.sin((a * Math.PI) / 180) * r} r={r * 0.85} fill={color}/>))}
      <Circle cx={x} cy={cy} r={r * 0.7} fill="#FFC23D"/>
    </G>);
}
function Grass({ x, y, s, w }, color) {
    return (<Path d={`M${x - s * 0.3} ${y} Q${x - s * 0.32} ${y - s * 0.3} ${x - s * 0.45} ${y - s * 0.45} M${x} ${y} Q${x} ${y - s * 0.35} ${x + s * 0.05} ${y - s * 0.6} M${x + s * 0.3} ${y} Q${x + s * 0.32} ${y - s * 0.3} ${x + s * 0.48} ${y - s * 0.42}`} stroke={color ?? w.colors.grass} strokeWidth={Math.max(1.5, s * 0.08)} strokeLinecap="round" fill="none"/>);
}
function Rock({ x, y, s, w, snowy }) {
    return (<G>
      <Ellipse cx={x} cy={y - s * 0.15} rx={s * 0.4} ry={s * 0.22} fill={w.colors.rock}/>
      <Ellipse cx={x - s * 0.1} cy={y - s * 0.24} rx={s * 0.14} ry={s * 0.06} fill="rgba(255,255,255,0.18)"/>
      {snowy ? <Ellipse cx={x - s * 0.05} cy={y - s * 0.3} rx={s * 0.26} ry={s * 0.09} fill={w.colors.snow}/> : null}
    </G>);
}
function Drift({ x, y, s, w }) {
    return (<G>
      <Ellipse cx={x + s * 0.05} cy={y + s * 0.02} rx={s * 0.62} ry={s * 0.2} fill={w.colors.snowShade}/>
      <Ellipse cx={x - s * 0.2} cy={y - s * 0.08} rx={s * 0.38} ry={s * 0.2} fill={w.colors.snow}/>
      <Ellipse cx={x + s * 0.22} cy={y - s * 0.04} rx={s * 0.42} ry={s * 0.16} fill={w.colors.snow}/>
    </G>);
}
/* Космос */
function Planet({ x, y, s, w, color, flip }) {
    const cy = y - s * 0.5;
    const r = s * 0.32;
    const tilt = flip ? -18 : 18;
    return (<G>
      <Circle cx={x} cy={cy} r={r} fill={color}/>
      <Path d={`M${x - r * 0.7} ${cy - r * 0.25} Q${x} ${cy - r * 0.05} ${x + r * 0.75} ${cy - r * 0.35}`} stroke="rgba(255,255,255,0.25)" strokeWidth={r * 0.18} fill="none" strokeLinecap="round"/>
      <Circle cx={x + r * 0.3} cy={cy + r * 0.3} r={r * 0.7} fill="rgba(0,0,0,0.18)"/>
      <Ellipse cx={x} cy={cy} rx={r * 1.6} ry={r * 0.42} fill="none" stroke={w.colors.ring} strokeWidth={Math.max(2, r * 0.14)} transform={`rotate(${tilt} ${x} ${cy})`}/>
      <Circle cx={x - r * 0.4} cy={cy - r * 0.4} r={r * 0.18} fill="rgba(255,255,255,0.45)"/>
    </G>);
}
function Moon({ x, y, s, w }) {
    const cy = y - s * 0.5;
    const r = s * 0.3;
    return (<G>
      <Circle cx={x} cy={cy} r={r * 1.35} fill="rgba(217,220,235,0.12)"/>
      <Circle cx={x} cy={cy} r={r} fill={w.colors.moon}/>
      <Circle cx={x - r * 0.35} cy={cy - r * 0.2} r={r * 0.22} fill={w.colors.crater}/>
      <Circle cx={x + r * 0.3} cy={cy + r * 0.35} r={r * 0.16} fill={w.colors.crater}/>
      <Circle cx={x + r * 0.35} cy={cy - r * 0.35} r={r * 0.1} fill={w.colors.crater}/>
    </G>);
}
function Rocket({ x, y, s, w, flip }) {
    const cy = y - s * 0.55;
    const a = flip ? -30 : 30;
    const h = s * 0.8;
    const b = s * 0.2;
    return (<G transform={`rotate(${a} ${x} ${cy})`}>
      <Path d={`M${x - b * 0.5} ${cy + h * 0.38} Q${x} ${cy + h * 0.85} ${x + b * 0.5} ${cy + h * 0.38} Z`} fill={w.colors.flame}/>
      <Path d={`M${x - b} ${cy + h * 0.32} L${x - b * 1.7} ${cy + h * 0.5} L${x - b} ${cy + h * 0.1} Z`} fill={w.colors.fin}/>
      <Path d={`M${x + b} ${cy + h * 0.32} L${x + b * 1.7} ${cy + h * 0.5} L${x + b} ${cy + h * 0.1} Z`} fill={w.colors.fin}/>
      <Path d={`M${x} ${cy - h * 0.5} Q${x + b * 1.4} ${cy - h * 0.1} ${x + b} ${cy + h * 0.38} L${x - b} ${cy + h * 0.38} Q${x - b * 1.4} ${cy - h * 0.1} ${x} ${cy - h * 0.5} Z`} fill={w.colors.rocket}/>
      <Path d={`M${x} ${cy - h * 0.5} Q${x + b * 0.7} ${cy - h * 0.32} ${x + b * 0.82} ${cy - h * 0.2} L${x - b * 0.82} ${cy - h * 0.2} Q${x - b * 0.7} ${cy - h * 0.32} ${x} ${cy - h * 0.5} Z`} fill={w.colors.fin}/>
      <Circle cx={x} cy={cy} r={b * 0.45} fill={w.colors.window} stroke="#B9C2E6" strokeWidth={b * 0.12}/>
    </G>);
}
function Star({ x, y, s, color }) {
    const cy = y - s * 0.4;
    const L = s * 0.35;
    const k = L * 0.22;
    return (<Polygon points={`${x},${cy - L} ${x + k},${cy - k} ${x + L},${cy} ${x + k},${cy + k} ${x},${cy + L} ${x - k},${cy + k} ${x - L},${cy} ${x - k},${cy - k}`} fill={color === '#FFFFFF' ? '#FFFFFF' : '#FFF4C2'}/>);
}
function Comet({ x, y, s, flip }) {
    const cy = y - s * 0.4;
    const d = flip ? -1 : 1;
    return (<G>
      <Path d={`M${x} ${cy} L${x - d * s * 0.9} ${cy - s * 0.35}`} stroke="rgba(255,255,255,0.35)" strokeWidth={s * 0.14} strokeLinecap="round"/>
      <Path d={`M${x} ${cy} L${x - d * s * 0.6} ${cy - s * 0.22}`} stroke="rgba(160,220,255,0.6)" strokeWidth={s * 0.08} strokeLinecap="round"/>
      <Circle cx={x} cy={cy} r={s * 0.1} fill="#FFFFFF"/>
    </G>);
}
/* Чужая планета */
function Ufo({ x, y, s, w }) {
    const cy = y - s * 0.75;
    return (<G>
      <Path d={`M${x - s * 0.2} ${cy + s * 0.08} L${x - s * 0.42} ${y} L${x + s * 0.42} ${y} L${x + s * 0.2} ${cy + s * 0.08} Z`} fill={w.colors.beam}/>
      <Ellipse cx={x} cy={cy - s * 0.08} rx={s * 0.2} ry={s * 0.18} fill={w.colors.dome} opacity={0.85}/>
      <Ellipse cx={x} cy={cy + s * 0.04} rx={s * 0.48} ry={s * 0.13} fill={w.colors.ufo}/>
      {[-0.3, 0, 0.3].map((k) => (<Circle key={k} cx={x + s * k} cy={cy + s * 0.06} r={s * 0.04} fill="#FFD166"/>))}
    </G>);
}
function Shroom(p) {
    const { x, y, s, w, flip } = p;
    const cap = flip ? w.colors.cap1 : w.colors.cap0;
    return (<G>
      {shadow(p, 0.7)}
      <Path d={`M${x - s * 0.08} ${y} Q${x - s * 0.12} ${y - s * 0.4} ${x - s * 0.04} ${y - s * 0.62} L${x + s * 0.06} ${y - s * 0.62} Q${x + s * 0.1} ${y - s * 0.4} ${x + s * 0.08} ${y} Z`} fill={w.colors.stalk}/>
      <Ellipse cx={x} cy={y - s * 0.66} rx={s * 0.46} ry={s * 0.3} fill={cap} opacity={0.25}/>
      <Path d={`M${x - s * 0.38} ${y - s * 0.6} Q${x} ${y - s * 1.05} ${x + s * 0.38} ${y - s * 0.6} Z`} fill={cap}/>
      <Circle cx={x - s * 0.12} cy={y - s * 0.75} r={s * 0.05} fill="rgba(255,255,255,0.7)"/>
      <Circle cx={x + s * 0.14} cy={y - s * 0.7} r={s * 0.04} fill="rgba(255,255,255,0.7)"/>
    </G>);
}
function Crater({ x, y, s, w }) {
    return (<G>
      <Ellipse cx={x} cy={y - s * 0.1} rx={s * 0.5} ry={s * 0.18} fill={w.colors.craterRim}/>
      <Ellipse cx={x} cy={y - s * 0.08} rx={s * 0.38} ry={s * 0.11} fill={w.colors.crater}/>
    </G>);
}
function Sprout(p) {
    const { x, y, s, w } = p;
    return (<G>
      {Grass(p, w.colors.sprout)}
      <Circle cx={x + s * 0.05} cy={y - s * 0.62} r={s * 0.08} fill={w.colors.sprout}/>
      <Circle cx={x - s * 0.45} cy={y - s * 0.47} r={s * 0.06} fill={w.colors.sprout}/>
    </G>);
}
/* Пустыня */
function Cactus(p) {
    const { x, y, s, w, flip } = p;
    const c = w.colors;
    const t = s * 0.16;
    const d = flip ? -1 : 1;
    return (<G>
      {shadow(p, 0.7)}
      <Rect x={x - t / 2} y={y - s * 0.9} width={t} height={s * 0.9} rx={t / 2} fill={c.cactus}/>
      <Path d={`M${x} ${y - s * 0.45} L${x + d * s * 0.26} ${y - s * 0.45} L${x + d * s * 0.26} ${y - s * 0.7}`} stroke={c.cactus} strokeWidth={t * 0.8} strokeLinecap="round" strokeLinejoin="round" fill="none"/>
      <Path d={`M${x} ${y - s * 0.32} L${x - d * s * 0.22} ${y - s * 0.32} L${x - d * s * 0.22} ${y - s * 0.52}`} stroke={c.cactus} strokeWidth={t * 0.7} strokeLinecap="round" strokeLinejoin="round" fill="none"/>
      <Rect x={x - t * 0.18} y={y - s * 0.86} width={t * 0.18} height={s * 0.8} rx={t * 0.1} fill={c.cactusLight}/>
      {p.color === '#FF6B8A' ? <Circle cx={x} cy={y - s * 0.92} r={t * 0.45} fill={p.color}/> : null}
    </G>);
}
function Palm(p) {
    const { x, y, s, w, flip } = p;
    const c = w.colors;
    const d = flip ? -1 : 1;
    const tx = x + d * s * 0.18;
    const ty = y - s * 0.95;
    const leaf = (ex, ey) => (<Path key={`${Math.round(ex)},${Math.round(ey)}`} d={`M${tx} ${ty} Q${tx + (ex - tx) * 0.5} ${ty - s * 0.22} ${ex} ${ey}`} stroke={c.leaf} strokeWidth={s * 0.1} strokeLinecap="round" fill="none"/>);
    return (<G>
      {shadow(p, 0.7)}
      <Path d={`M${x} ${y} Q${x + d * s * 0.02} ${y - s * 0.5} ${tx} ${ty}`} stroke={c.trunk} strokeWidth={s * 0.09} strokeLinecap="round" fill="none"/>
      {leaf(tx - s * 0.42, ty + s * 0.12)}
      {leaf(tx + s * 0.42, ty + s * 0.12)}
      {leaf(tx - s * 0.3, ty - s * 0.12)}
      {leaf(tx + s * 0.32, ty - s * 0.1)}
      <Circle cx={tx - s * 0.04} cy={ty + s * 0.05} r={s * 0.05} fill={c.trunk}/>
      <Circle cx={tx + s * 0.05} cy={ty + s * 0.06} r={s * 0.05} fill={c.trunk}/>
    </G>);
}
function Pyramid(p) {
    const { x, y, s, w } = p;
    return (<G>
      {shadow(p, 1.1)}
      <Polygon points={`${x},${y - s * 0.7} ${x + s * 0.55},${y} ${x - s * 0.55},${y}`} fill={w.colors.pyramid}/>
      <Polygon points={`${x},${y - s * 0.7} ${x + s * 0.55},${y} ${x + s * 0.12},${y}`} fill={w.colors.pyramidShade}/>
    </G>);
}
function Dune({ x, y, s, w }) {
    return <Path d={`M${x - s * 0.7} ${y} Q${x - s * 0.15} ${y - s * 0.38} ${x + s * 0.7} ${y} Z`} fill={w.colors.dune}/>;
}
/* Морское дно */
function Weed({ x, y, s, w }) {
    const strand = (dx, h, color) => (<Path key={dx} d={`M${x + dx} ${y} C${x + dx - s * 0.15} ${y - h * 0.3} ${x + dx + s * 0.15} ${y - h * 0.6} ${x + dx} ${y - h}`} stroke={color} strokeWidth={s * 0.09} strokeLinecap="round" fill="none"/>);
    return (<G>
      {strand(-s * 0.15, s * 0.8, w.colors.weed)}
      {strand(0, s * 1.05, w.colors.weed2)}
      {strand(s * 0.16, s * 0.7, w.colors.weed)}
    </G>);
}
function CoralTree({ x, y, s, color }) {
    const t = s * 0.1;
    const branches = [
        [0, 0, 0, -0.5, 1],
        [0, -0.3, -0.28, -0.62, 0.85],
        [0, -0.25, 0.3, -0.55, 0.85],
        [-0.28, -0.62, -0.36, -0.82, 0.7],
        [0.3, -0.55, 0.42, -0.75, 0.7],
        [0, -0.5, 0.05, -0.85, 0.75],
    ];
    return (<G>
      {branches.map(([x1, y1, x2, y2, k], i) => (<Path key={i} d={`M${x + s * x1} ${y + s * y1} L${x + s * x2} ${y + s * y2}`} stroke={color} strokeWidth={t * k} strokeLinecap="round"/>))}
    </G>);
}
function Fish({ x, y, s, color, flip, w }) {
    const cy = y - s * 0.6;
    const d = flip ? -1 : 1;
    const l = s * 0.32;
    return (<G>
      <Path d={`M${x - d * l * 0.9} ${cy} L${x - d * l * 1.45} ${cy - l * 0.4} L${x - d * l * 1.45} ${cy + l * 0.4} Z`} fill={color}/>
      <Ellipse cx={x} cy={cy} rx={l} ry={l * 0.55} fill={color}/>
      <Path d={`M${x - d * l * 0.2} ${cy - l * 0.5} L${x + d * l * 0.2} ${cy + l * 0.5}`} stroke="rgba(255,255,255,0.35)" strokeWidth={l * 0.15}/>
      <Circle cx={x + d * l * 0.5} cy={cy - l * 0.1} r={l * 0.12} fill={w.colors.eye}/>
      <Circle cx={x + d * l * 1.3} cy={cy - l * 0.6} r={l * 0.12} fill="none" stroke={w.colors.bubble} strokeWidth={1.5}/>
    </G>);
}
function Shell({ x, y, s, w }) {
    const r = s * 0.3;
    return (<G>
      <Path d={`M${x - r} ${y} Q${x} ${y - r * 1.8} ${x + r} ${y} Z`} fill={w.colors.shell}/>
      {[-0.5, 0, 0.5].map((k) => (<Path key={k} d={`M${x} ${y - r * 0.05} L${x + k * r} ${y - r * 0.75}`} stroke="rgba(0,0,0,0.12)" strokeWidth={1.2}/>))}
    </G>);
}
function Bubbles({ x, y, s, w }) {
    const list = [
        [0, -0.3, 0.1],
        [0.15, -0.6, 0.07],
        [-0.1, -0.85, 0.05],
    ];
    return (<G>
      {list.map(([dx, dy, r], i) => (<Circle key={i} cx={x + s * dx} cy={y + s * dy} r={s * r} fill="none" stroke={w.colors.bubble} strokeWidth={1.5}/>))}
    </G>);
}
function Starfish({ x, y, s, color }) {
    const cy = y - s * 0.2;
    const R = s * 0.3;
    const pts = Array.from({ length: 10 }, (_, i) => {
        const a = (Math.PI / 5) * i - Math.PI / 2;
        const rr = i % 2 === 0 ? R : R * 0.45;
        return `${x + Math.cos(a) * rr},${cy + Math.sin(a) * rr}`;
    }).join(' ');
    return <Polygon points={pts} fill={color}/>;
}
/* Апельсиновая роща */
function OrangeTree(p) {
    const { x, y, s, w, flip } = p;
    const c = w.colors;
    const fruits = flip ? [[-0.25, -0.6], [0.18, -0.82], [0.3, -0.5], [-0.05, -0.95]] : [[0.25, -0.6], [-0.18, -0.82], [-0.3, -0.5], [0.05, -0.95]];
    return (<G>
      {shadow(p)}
      <Rect x={x - s * 0.07} y={y - s * 0.45} width={s * 0.14} height={s * 0.45} rx={s * 0.05} fill={c.trunk}/>
      <Circle cx={x} cy={y - s * 0.72} r={s * 0.42} fill={c.leaf0}/>
      <Circle cx={x - s * 0.12} cy={y - s * 0.82} r={s * 0.26} fill={c.leaf1}/>
      {fruits.map(([dx, dy], i) => (<G key={i}>
          <Circle cx={x + s * dx} cy={y + s * dy} r={s * 0.085} fill={c.orange}/>
          <Circle cx={x + s * dx - s * 0.025} cy={y + s * dy - s * 0.025} r={s * 0.025} fill={c.orangeHi}/>
        </G>))}
    </G>);
}
function Crate(p) {
    const { x, y, s, w } = p;
    const c = w.colors;
    const bw = s * 0.7;
    const bh = s * 0.36;
    return (<G>
      {shadow(p, 0.9)}
      {[-0.22, 0, 0.22].map((dx, i) => (<Circle key={i} cx={x + s * dx} cy={y - bh - s * 0.04} r={s * 0.11} fill={c.orange}/>))}
      <Rect x={x - bw / 2} y={y - bh} width={bw} height={bh} rx={s * 0.03} fill={c.crate}/>
      <Path d={`M${x - bw / 2} ${y - bh * 0.5} L${x + bw / 2} ${y - bh * 0.5}`} stroke={c.crateDark} strokeWidth={s * 0.04}/>
      <Path d={`M${x - bw / 2 + s * 0.04} ${y - bh} L${x - bw / 2 + s * 0.04} ${y} M${x + bw / 2 - s * 0.04} ${y - bh} L${x + bw / 2 - s * 0.04} ${y}`} stroke={c.crateDark} strokeWidth={s * 0.04}/>
    </G>);
}
function FallenOrange({ x, y, s, w }) {
    return (<G>
      <Circle cx={x} cy={y - s * 0.18} r={s * 0.2} fill={w.colors.orange}/>
      <Circle cx={x - s * 0.06} cy={y - s * 0.24} r={s * 0.06} fill={w.colors.orangeHi}/>
      <Path d={`M${x} ${y - s * 0.38} Q${x + s * 0.15} ${y - s * 0.5} ${x + s * 0.25} ${y - s * 0.42}`} stroke={w.colors.leaf1} strokeWidth={s * 0.08} strokeLinecap="round" fill="none"/>
    </G>);
}
/* Пляж */
function Umbrella(p) {
    const { x, y, s, w, color, flip } = p;
    const c = w.colors;
    const tilt = flip ? -12 : 12;
    const top = y - s * 0.95;
    const r = s * 0.48;
    return (<G>
      <Ellipse cx={x} cy={y} rx={s * 0.5} ry={s * 0.08} fill={w.shadow}/>
      <G transform={`rotate(${tilt} ${x} ${y})`}>
        <Path d={`M${x} ${y} L${x} ${top}`} stroke={c.pole} strokeWidth={s * 0.05} strokeLinecap="round"/>
        <Path d={`M${x - r} ${top + s * 0.18} Q${x} ${top - s * 0.32} ${x + r} ${top + s * 0.18} Z`} fill={color}/>
        <Path d={`M${x - r * 0.33} ${top + s * 0.18} Q${x - r * 0.12} ${top - s * 0.2} ${x} ${top - s * 0.06} Q${x + r * 0.12} ${top - s * 0.2} ${x + r * 0.33} ${top + s * 0.18} Z`} fill="#FFFFFF" opacity={0.85}/>
      </G>
    </G>);
}
function Castle(p) {
    const { x, y, s, w } = p;
    const c = w.colors;
    const bw = s * 0.7;
    return (<G>
      {shadow(p, 1)}
      <Rect x={x - bw / 2} y={y - s * 0.32} width={bw} height={s * 0.32} fill={c.sand}/>
      <Rect x={x - s * 0.16} y={y - s * 0.62} width={s * 0.32} height={s * 0.32} fill={c.sand}/>
      {[-0.35, -0.2, 0.2, 0.35].map((dx, i) => (<Rect key={i} x={x + s * dx - s * 0.05} y={y - s * 0.4} width={s * 0.1} height={s * 0.08} fill={c.sand}/>))}
      <Path d={`M${x - s * 0.06} ${y} L${x - s * 0.06} ${y - s * 0.14} Q${x} ${y - s * 0.2} ${x + s * 0.06} ${y - s * 0.14} L${x + s * 0.06} ${y} Z`} fill={c.sandDark}/>
      <Path d={`M${x} ${y - s * 0.62} L${x} ${y - s * 0.85}`} stroke={c.sandDark} strokeWidth={s * 0.03}/>
      <Path d={`M${x} ${y - s * 0.85} L${x + s * 0.16} ${y - s * 0.79} L${x} ${y - s * 0.73} Z`} fill="#FF6B6B"/>
    </G>);
}
function Ball({ x, y, s, color }) {
    const r = s * 0.25;
    const cy = y - r;
    return (<G>
      <Circle cx={x} cy={cy} r={r} fill="#FFFFFF"/>
      <Path d={`M${x} ${cy - r} A${r} ${r} 0 0 1 ${x + r} ${cy} L${x} ${cy} Z`} fill={color}/>
      <Path d={`M${x} ${cy + r} A${r} ${r} 0 0 1 ${x - r} ${cy} L${x} ${cy} Z`} fill={color}/>
      <Circle cx={x} cy={cy} r={r} fill="none" stroke="rgba(0,0,0,0.12)" strokeWidth={1}/>
    </G>);
}
/* Кристальная пещера */
function Crystal(p) {
    const { x, y, s, w, flip } = p;
    const c1 = flip ? w.colors.crystal2 : w.colors.crystal;
    const c2 = flip ? w.colors.crystal : w.colors.crystal2;
    const shard = (dx, h, wdt, tilt, color) => {
        const bx = x + dx;
        const tx = bx + tilt;
        return (<G key={dx}>
        <Polygon points={`${bx - wdt},${y} ${bx - wdt},${y - h * 0.75} ${tx},${y - h} ${bx + wdt},${y - h * 0.75} ${bx + wdt},${y}`} fill={color}/>
        <Polygon points={`${bx},${y} ${bx},${y - h * 0.75} ${tx},${y - h} ${bx + wdt},${y - h * 0.75} ${bx + wdt},${y}`} fill="rgba(255,255,255,0.22)"/>
      </G>);
    };
    return (<G>
      <Ellipse cx={x} cy={y - s * 0.4} rx={s * 0.55} ry={s * 0.5} fill={c1} opacity={0.12}/>
      {shadow(p, 0.9)}
      {shard(-s * 0.22, s * 0.55, s * 0.09, -s * 0.06, c2)}
      {shard(s * 0.22, s * 0.6, s * 0.1, s * 0.07, c2)}
      {shard(0, s * 0.95, s * 0.13, 0, c1)}
    </G>);
}
function Gem({ x, y, s, color }) {
    const cy = y - s * 0.3;
    const r = s * 0.28;
    return (<G>
      <Polygon points={`${x - r},${cy - r * 0.3} ${x - r * 0.5},${cy - r * 0.8} ${x + r * 0.5},${cy - r * 0.8} ${x + r},${cy - r * 0.3} ${x},${cy + r}`} fill={color}/>
      <Polygon points={`${x - r * 0.5},${cy - r * 0.8} ${x},${cy - r * 0.3} ${x - r},${cy - r * 0.3}`} fill="rgba(255,255,255,0.4)"/>
    </G>);
}
function GlowShroom(p) {
    return (<G>
      <Circle cx={p.x} cy={p.y - p.s * 0.65} r={p.s * 0.55} fill={p.flip ? p.w.colors.cap1 : p.w.colors.cap0} opacity={0.15}/>
      {Shroom(p)}
    </G>);
}
const DRAW = {
    tree: RoundTree,
    pine: Pine,
    bush: Bush,
    flower: Flower,
    grass: (p) => Grass(p),
    rock: Rock,
    drift: Drift,
    planet: Planet,
    moon: Moon,
    rocket: Rocket,
    star: Star,
    comet: Comet,
    ufo: Ufo,
    shroom: Shroom,
    crater: Crater,
    sprout: Sprout,
    cactus: Cactus,
    palm: Palm,
    pyramid: Pyramid,
    dune: Dune,
    weed: Weed,
    coralTree: CoralTree,
    fish: Fish,
    shell: Shell,
    bubbles: Bubbles,
    starfish: Starfish,
    crystal: Crystal,
    gem: Gem,
    glowShroom: GlowShroom,
    orangeTree: OrangeTree,
    crate: Crate,
    fallenOrange: FallenOrange,
    umbrella: Umbrella,
    castle: Castle,
    ball: Ball,
};
// Мир в своих цветах (их добавляет агент новинок магазина): 'w:<основа>~#ВЕРХ~#НИЗ~#ТРОПИНКА'.
export function parseWorld(value) {
    const m = /^w:([a-z]+)~(#[0-9A-Fa-f]{6})~(#[0-9A-Fa-f]{6})~(#[0-9A-Fa-f]{6})$/.exec(value || '');
    if (!m) return { kind: value || 'meadow', colors: null };
    return { kind: m[1], colors: [m[2], m[3], m[4]] };
}

export const MapScenery = memo(function MapScenery({ width, height, points, kind: value, dark, seed, preview = false, }) {
    if (width <= 0 || height <= 0)
        return null;
    const { kind, colors: custom } = parseWorld(value);
    const base = worldOf(kind, dark);
    const w = custom ? { ...base, bg: [custom[0], custom[1]], trail: { ...base.trail, fill: custom[2] } } : base;
    const scene = preview ? layoutPreview(width, height, w, seed) : { items: layout(points, width, height, w, seed), points };
    const trail = trailPath(scene.points);
    const snowy = kind === 'winter';
    const id = `bg${kind}${seed}${custom ? custom.join('').replace(/#/g, '') : ''}`;
    const sr = rng(seed ^ 0x9e3779b9);
    const starCount = w.stars ? Math.max(preview ? 10 : 0, Math.round((w.stars * width * height) / (350 * 900))) : 0;
    const tw = preview ? 14 : 24;
    const nebula = kind === 'space' ? '#6A4BFF' : kind === 'alien' ? '#FF5FD2' : null;
    return (<Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={w.bg[0]}/>
          <Stop offset="1" stopColor={w.bg[1]}/>
        </LinearGradient>
        {nebula ? (<RadialGradient id={`${id}n`} cx="0.7" cy="0.3" r="0.6">
            <Stop offset="0" stopColor={nebula} stopOpacity={0.35}/>
            <Stop offset="1" stopColor={nebula} stopOpacity={0}/>
          </RadialGradient>) : null}
      </Defs>
      <Rect x={0} y={0} width={width} height={height} fill={`url(#${id})`}/>
      {nebula ? <Rect x={0} y={0} width={width} height={height} fill={`url(#${id}n)`}/> : null}
      {Array.from({ length: starCount }, (_, i) => (<Circle key={`s${i}`} cx={sr() * width} cy={sr() * height} r={0.6 + sr() * 1.4} fill="#FFFFFF" opacity={0.35 + sr() * 0.6}/>))}
      {trail ? (<G>
          {w.trail.glow ? <Path d={trail} stroke={w.trail.edge} strokeWidth={tw * 1.9} strokeLinecap="round" fill="none"/> : null}
          <Path d={trail} stroke={w.trail.edge} strokeWidth={tw * 1.25} strokeLinecap="round" fill="none"/>
          <Path d={trail} stroke={w.trail.fill} strokeWidth={tw} strokeLinecap="round" fill="none"/>
          <Path d={trail} stroke={w.trail.dots} strokeWidth={tw * 0.2} strokeLinecap="round" strokeDasharray={`1 ${tw * 0.66}`} fill="none" opacity={w.trail.glow ? 0.8 : 1}/>
        </G>) : null}
      {scene.items.map((it, i) => (<G key={i}>{DRAW[it.kind]({ x: it.x, y: it.y, s: it.s, w, color: it.color, flip: it.flip, snowy })}</G>))}
    </Svg>);
});

// Миры карты тем. free — есть у всех; остальные — в магазине (shop_items kind='world': за монеты
// или «с Плюсом»; агент новинок иногда добавляет миры в своих цветах). Зима меняет только поляну.
export const WORLDS = [
  { id: 'meadow', title: 'Поляна', free: true },
  { id: 'orchard', title: 'Апельсиновая роща', free: true },
  { id: 'beach', title: 'Пляж' },
  { id: 'desert', title: 'Пустыня' },
  { id: 'sea', title: 'Морское дно' },
  { id: 'alien', title: 'Чужая планета' },
  { id: 'space', title: 'Космос' },
  { id: 'crystal', title: 'Кристальная пещера' },
];

export default MapScenery;
