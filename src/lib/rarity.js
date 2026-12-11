// Редкость вещи по цене — одна шкала для магазина, каталога и наград.
import { tr } from '../i18n';

export const MYTHIC = 75000;
export const LEGEND = 5000;

export function rarityOf(price) {
  if (price >= MYTHIC) return { key: 'mythic', label: tr('МИФИЧЕСКОЕ'), color: '#C026D3', bg: '#FCE7FB' };
  if (price >= LEGEND) return { key: 'legend', label: tr('ЛЕГЕНДАРНОЕ'), color: '#B07A00', bg: '#FFF4CC' };
  return null;
}
