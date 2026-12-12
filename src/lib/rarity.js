// Редкость вещи по цене — одна шкала для магазина, каталога и страницы предмета.
// color — текст и рамка, bg — фон карточки, short — короткая метка для маленьких карточек.
import { tr } from '../i18n';
import { ink, surf } from '../theme';

// 12 дек: 4 редкости. Легендарные — от 2 000, мифические (красные) — 1 000–1 999, редкие — 300–999, обычные — до 300.
export const LEGEND = 2000;
export const MYTHIC = 1000;

const TIERS = [
  { key: 'legend', min: LEGEND, label: 'ЛЕГЕНДАРНОЕ', short: 'Легенда', color: '#B45309', bg: '#FFF4CC' },
  { key: 'mythic', min: MYTHIC, label: 'МИФИЧЕСКОЕ', short: 'Миф', color: '#DC2626', bg: '#FEE2E2' },
  { key: 'rare', min: 300, label: 'РЕДКОЕ', short: 'Редкое', color: '#1D4ED8', bg: '#E6EEFF' },
  { key: 'common', min: 1, label: 'ОБЫЧНОЕ', short: 'Обычное', color: '#5B6470', bg: '#F1F3F5' },
];

// null — вещь без цены (бесплатная, награда, с Плюсом).
export function rarityOf(price) {
  const t = TIERS.find((x) => price >= x.min);
  if (!t || !price) return null;
  // в тёмном оформлении: светлый текст и тёмная подложка того же оттенка
  return { ...t, color: ink(t.color), bg: surf(t.bg), label: tr(t.label), short: tr(t.short) };
}
