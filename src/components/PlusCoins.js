// «Месяц Ками Плюс за монеты»: ребёнок копит монеты за занятия (примерно год) и сам меняет их на месяц Плюса.
// Показывается на экране Плюса и в закрытом магазине.
import { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Card, Button, ProgressBar } from './ui';
import { Coin } from './icons';
import { colors, ink, registerStyles, surf } from '../theme';
import { tr } from '../i18n';
import { fmtCoins } from './CoinBalance';

export default function PlusCoins({ plan, coins = 0, onBuy }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const price = plan?.coinPrice || 15000;
  const paidPlus = plan?.plus && ['paid', 'trial', 'comp'].includes(plan.source);
  const free = plan?.source === 'free_period';
  const enough = coins >= price;
  const until = plan?.coinsUntil ? new Date(plan.coinsUntil).toLocaleDateString('ru-RU') : null;

  async function buy() {
    setBusy(true);
    setNote('');
    try {
      await onBuy();
      setNote(tr('Готово! Месяц Ками Плюс твой.'));
    } catch (e) {
      setNote(e.message);
    }
    setBusy(false);
  }

  return (
    <Card style={styles.card}>
      <Text style={styles.title}>🪙 {tr('Месяц Плюса за монеты')}</Text>
      <Text style={styles.small}>{tr('Занимайся каждый день, копи монеты и обменяй их на месяц Ками Плюс — без денег.')}</Text>
      <View style={styles.row} accessible accessibilityLabel={tr('{0} из {1} монет', coins, price)}>
        <Coin size={18} />
        <Text style={styles.num}>{fmtCoins(coins)} / {fmtCoins(price)}</Text>
      </View>
      <ProgressBar value={Math.min(1, coins / price)} />
      {!!until && <Text style={styles.ok}>{tr('Плюс за монеты действует до {0}.', until)}</Text>}
      {paidPlus ? (
        <Text style={styles.small}>{tr('Ками Плюс уже подключён — монеты пригодятся в магазине.')}</Text>
      ) : free ? (
        <Text style={styles.small}>{tr('Сейчас Плюс бесплатный для всех — копи монеты на потом.')}</Text>
      ) : (
        <Button
          title={busy ? tr('Подождите…') : enough ? tr('Обменять {0} монет', fmtCoins(price)) : tr('Ещё {0} монет', fmtCoins(price - coins))}
          onPress={buy}
          disabled={busy || !enough}
        />
      )}
      {!!note && <Text style={styles.note}>{note}</Text>}
    </Card>
  );
}

let styles;
registerStyles(() => {
  styles = StyleSheet.create({
    card: { gap: 8, borderColor: '#F5C443', borderWidth: 2, backgroundColor: surf('#FFFBEB') },
    title: { fontSize: 16, fontWeight: '800', color: ink('#8A5A00') },
    small: { fontSize: 13, color: colors.muted },
    row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    num: { fontSize: 18, fontWeight: '800', color: colors.text },
    ok: { fontSize: 13, fontWeight: '700', color: colors.green },
    note: { fontSize: 14, fontWeight: '700', color: colors.text },
  });
});
