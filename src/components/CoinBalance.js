// Баланс монет в правом верхнем углу экранов. Число берётся из CoinsContext (его даёт App).
import { ink, registerStyles, surf } from '../theme';
import { createContext, useContext } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Coin } from './icons';
import { tr } from '../i18n';

export const CoinsContext = createContext(null);

// Строка заголовка: название слева, монеты справа.
export const coinRow = { flexDirection: 'row', alignItems: 'center', gap: 10 };

// Короткая запись больших сумм, чтобы плашка не разъезжалась: 12 450 · 430 тыс. · 10,4 млн.
export function fmtCoins(n) {
  const v = Number(n) || 0;
  if (v >= 1e6) return `${(Math.floor(v / 1e5) / 10).toLocaleString('ru-RU')} ${tr('млн')}`;
  if (v >= 1e5) return `${Math.floor(v / 1e3).toLocaleString('ru-RU')} ${tr('тыс.')}`;
  return v.toLocaleString('ru-RU');
}

export default function CoinBalance() {
  const coins = useContext(CoinsContext);
  if (coins == null) return null;
  return (
    <View style={styles.pill} accessible accessibilityLabel={tr('Монет: {0}', coins)}>
      <Coin size={18} />
      <Text style={styles.text}>{fmtCoins(coins)}</Text>
    </View>
  );
}

let styles;
registerStyles(() => {
  styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: surf('#FBF1D6'), paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, alignSelf: 'flex-start' },
  text: { fontSize: 15, fontWeight: '800', color: ink('#7A5200') },
});
});
