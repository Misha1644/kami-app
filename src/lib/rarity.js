// Редкость вещи по цене — одна шкала для магазина, каталога и страницы предмета.
// color — текст и рамка, bg — фон карточки, short — короткая метка для маленьких карточек.
import { tr } from '../i18n';
import { ink, surf } from '../theme';

// Самые редкие — легендарные (от 10 000 ≈ год занятий), ниже — мифические (4 000–9 999, красные).
export const LEGEND = 10000;
export const MYTHIC = 4000;

const TIERS = [
  { key: 'legend', min: LEGEND, label: 'ЛЕГЕНДАРНОЕ', short: 'Легенда', color: '#B45309', bg: '#FFF4CC' },
  { key: 'mythic', min: MYTHIC, label: 'МИФИЧЕСКОЕ', short: 'Миф', color: '#DC2626', bg: '#FEE2E2' },
  { key: 'epic', min: 1500, label: 'ЭПИЧЕСКОЕ', short: 'Эпик', color: '#7C3AED', bg: '#F1EAFF' },
  { key: 'rare', min: 400, label: 'РЕДКОЕ', short: 'Редкое', color: '#1D4ED8', bg: '#E6EEFF' },
  { key: 'uncommon', min: 150, label: 'НЕОБЫЧНОЕ', short: 'Необычное', color: '#15803D', bg: '#E7F7EC' },
  { key: 'common', min: 1, label: 'ОБЫЧНОЕ', short: 'Обычное', color: '#5B6470', bg: '#F1F3F5' },
];

// null — вещь без цены (бесплатная, награда, с Плюсом).
export function rarityOf(price) {
  const t = TIERS.find((x) => price >= x.min);
  if (!t || !price) return null;
  // в тёмном оформлении: светлый текст и тёмная подложка того же оттенка
  return { ...t, color: ink(t.color), bg: surf(t.bg), label: tr(t.label), short: tr(t.short) };
}
