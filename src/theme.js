// Цвета и отступы приложения — одно место, чтобы менять стиль целиком.
// Оформление (12 дек): светлое / тёмное (или «как в телефоне») + цветовая тема, как в Tutto.
// `colors` — один и тот же объект; applyTheme() меняет его значения и пересоздаёт стили всех экранов
// (каждый экран регистрирует свои стили через registerStyles). После этого App перерисовывается.
import { Appearance } from 'react-native';

const LIGHT = {
  bg: '#F6F7F4',
  card: '#FFFFFF',
  border: '#DDE2DE',
  text: '#1B1F1D',
  muted: '#5B635F',
  track: '#E7ECE8',
  orange: '#E8833A',
  orangeLight: '#FDEBDD',
  orangeText: '#8A4413',
  danger: '#B42318',
  dangerLight: '#FDECEA',
};
const DARK = {
  bg: '#111513',
  card: '#1B211F',
  border: '#2F3835',
  text: '#ECEFED',
  muted: '#A3ADA8',
  track: '#2A3230',
  orange: '#F0954F',
  orangeLight: '#3A2A1C',
  orangeText: '#F5B07A',
  danger: '#F97066',
  dangerLight: '#3A1F1D',
};

// Цветовые темы: главный цвет (кнопки, полоски, выделение). plus — только с Ками Плюс.
export const THEMES = [
  { id: 'kami', title: 'Ками', swatch: '#1F7A52', light: ['#1F7A52', '#165C3D', '#EEF6F1', '#2F9E6E'], dark: ['#2E9E6B', '#6FD8A2', '#17302A', '#3DBA82'] },
  { id: 'sea', title: 'Море', swatch: '#1570EF', plus: true, light: ['#1570EF', '#0B4FB3', '#EAF2FE', '#3B8BF5'], dark: ['#2E7FF0', '#8CB8FA', '#152A45', '#4C93F5'] },
  { id: 'berry', title: 'Малина', swatch: '#C11574', plus: true, light: ['#C11574', '#8E0F55', '#FCEAF4', '#DD2590'], dark: ['#D9408F', '#F5A3CC', '#3A1A2B', '#E35AA0'] },
  { id: 'galaxy', title: 'Галактика', swatch: '#6B3FB8', plus: true, light: ['#6B3FB8', '#4E2A8E', '#F3ECFC', '#8456D6'], dark: ['#8B5CF6', '#C4B1FA', '#2A2140', '#9D74F7'] },
  { id: 'sunset', title: 'Закат', swatch: '#D9482B', plus: true, light: ['#D9482B', '#A3321C', '#FDEDE8', '#EC6A4C'], dark: ['#EC6A4C', '#F8B3A2', '#3D2019', '#F07D62'] },
  { id: 'orchard', title: 'Апельсин', swatch: '#E07B00', plus: true, light: ['#C96E00', '#8F4E00', '#FFF2E0', '#E58A12'], dark: ['#E58A12', '#FAC27A', '#3B2A14', '#F09A2A'] },
  { id: 'lagoon', title: 'Лагуна', swatch: '#0E9384', plus: true, light: ['#0E9384', '#0A6B60', '#E6F6F4', '#15B3A1'], dark: ['#15B3A1', '#7FE0D4', '#123330', '#2AC2B0'] },
  { id: 'night', title: 'Ночь', swatch: '#3538CD', plus: true, light: ['#3538CD', '#2D2F9E', '#EEF0FF', '#5558E8'], dark: ['#6366F1', '#B4B6FC', '#1F2147', '#7779F5'] },
];

export const colors = {};
let dark = false;
export const isDark = () => dark;

const registry = [];
// Экран регистрирует функцию, которая (пере)создаёт его стили из текущих цветов.
export function registerStyles(fn) {
  registry.push(fn);
  fn();
}

// mode: 'system' | 'light' | 'dark'; system — схема телефона ('light' | 'dark').
export function applyTheme(mode = 'system', themeId = 'kami', system = Appearance.getColorScheme()) {
  dark = mode === 'dark' || (mode === 'system' && system === 'dark');
  const t = THEMES.find((x) => x.id === themeId) || THEMES[0];
  const [green, greenDark, greenLight, greenBar] = dark ? t.dark : t.light;
  Object.assign(colors, dark ? DARK : LIGHT, { green, greenDark, greenLight, greenBar });
  registry.forEach((fn) => fn());
  return dark;
}

// --- Подстройка «зашитых» цветов под тёмный режим ---
function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  const x = hexToRgb(a); const y = hexToRgb(b);
  const c = x.map((v, i) => Math.round(v + (y[i] - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
// Светлая подложка (карточка, плашка): в тёмном — тёмная с оттенком исходного цвета.
export function surf(hex) {
  if (!dark) return hex;
  if (/^#fff(fff)?$/i.test(hex)) return colors.card;
  return mix(hex, '#161B19', 0.82);
}
// Тёмный/насыщенный текст: в тёмном — светлый того же оттенка.
export function ink(hex) {
  return dark ? mix(hex, '#FFFFFF', 0.7) : hex;
}
// Светлая рамка: в тёмном — приглушённая.
export function line(hex) {
  return dark ? mix(hex, '#161B19', 0.72) : hex;
}

export const radius = { sm: 10, md: 14, lg: 16, xl: 20 };

applyTheme();
