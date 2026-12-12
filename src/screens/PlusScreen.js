// «Ками Плюс» — подписка для родителей.
// Бесплатно — всё для учёбы. С Плюсом — магазин, сундуки, контрольные, подробные отчёты, оформление.
// Тарифы: месяц/год на 1 ребёнка, семейный — до 3 детей. Ещё можно обменять монеты на месяц Плюса.
// Пробный период 3 дня (один раз на аккаунт). Оплата — через App Store / Google Play,
// пока не подключена (PAYMENTS_ENABLED). Цены — предварительные, их легко поменять в PLANS.
import { useEffect, useRef, useState } from 'react';
import ParentalGate from '../components/ParentalGate';
import { PAYMENTS_ENABLED, TRIAL_DAYS } from '../config';
import { ScrollView, View, Text, Pressable, StyleSheet } from 'react-native';
import Kami from '../components/Kami';
import { Button, Card } from '../components/ui';
import { colors, radius, ink, line, registerStyles, surf } from '../theme';
import { KAMI_COLORS } from '../data/content';
import { tr } from '../i18n';
import PlusCoins from '../components/PlusCoins';

// Обычный Плюс — на 1 ребёнка, семейный — на всех детей аккаунта (до 3).
const PLANS = [
  { id: 'year', title: 'Год · 1 ребёнок', price: '39,99 €', note: '3,33 € в месяц · выгоднее на 33%' },
  { id: 'month', title: 'Месяц · 1 ребёнок', price: '4,99 €', note: 'можно отменить в любой момент' },
  { id: 'family-year', title: 'Семья на год · до 3 детей', price: '79,99 €', note: '6,67 € в месяц · выгоднее на 33%' },
  { id: 'family', title: 'Семья на месяц · до 3 детей', price: '9,99 €', note: 'в месяц · Плюс у всех детей в аккаунте' },
];

// Бесплатно — всё для учёбы. С Плюсом — магазин, сундуки, контрольные, подробные отчёты, оформление.
const BENEFITS = [
  { title: 'Уроки, повторение, работа над ошибками', free: '✓', plus: '✓' },
  { title: 'Расписание и темы', free: '✓', plus: '✓' },
  { title: 'Лига с друзьями', free: '✓', plus: '✓' },
  { title: 'Отчёт родителю', free: 'раз в месяц', plus: 'каждую неделю' },
  { title: 'Магазин и сундуки', free: '—', plus: '✓' },
  { title: 'Пробные контрольные', free: '—', plus: '✓' },
  { title: 'Статистика и трудные слова', free: '—', plus: '✓' },
  { title: 'Цвета оформления', free: '1', plus: '8' },
  { title: 'Фиолетовый Ками', free: '—', plus: '✓' },
  { title: 'Подарок при оформлении', free: '—', plus: '+500 монет' },
];

export default function PlusScreen({ plan, onBack, onStartTrial, toBuy, coins = 0, kidsCount = 1, onBuyPlusCoins }) {
  const scrollRef = useRef(null);
  // «Оформить» с плашки на главной — сразу к тарифам
  useEffect(() => {
    if (!toBuy) return undefined;
    const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 350);
    return () => clearTimeout(t);
  }, [toBuy]);
  const [picked, setPicked] = useState('year');
  const [note, setNote] = useState('');
  const [gate, setGate] = useState(false);
  const [busy, setBusy] = useState(false);

  async function trial() {
    setBusy(true);
    setNote('');
    try {
      await onStartTrial();
      setNote(tr('Готово! Ками Плюс открыт на {0} дня.', TRIAL_DAYS));
    } catch (e) {
      setNote(e.message);
    }
    setBusy(false);
  }

  return (
    <ScrollView ref={scrollRef} contentContainerStyle={styles.wrap}>
      <Pressable onPress={onBack} accessibilityRole="button" style={styles.back}>
        <Text style={styles.backText}>{tr('‹ Назад')}</Text>
      </Pressable>

      <View style={styles.hero}>
        <Kami size={130} color={KAMI_COLORS['color-plus']} />
        <Text style={styles.h1}>{tr('Ками Плюс')}</Text>
        <Text style={styles.muted}>{tr('Учиться можно бесплатно. С Плюсом — магазин, сундуки, контрольные и подробные отчёты.')}</Text>
      </View>

      {plan.plus && (
        <Card style={styles.active}>
          <Text style={styles.activeTitle}>{tr('Ками Плюс подключён')}</Text>
          <Text style={styles.small}>
            {plan.source === 'comp'
              ? tr('Бессрочно — подарок от разработчика.')
              : plan.source === 'free_period'
                ? tr('Сейчас Ками Плюс бесплатно для всех — до {0}.', new Date(plan.expiresAt).toLocaleDateString('ru-RU'))
              : plan.source === 'trial'
                ? tr('Пробный период до {0}. Потом магазин и подробные отчёты закроются, а уроки останутся бесплатными.', new Date(plan.expiresAt).toLocaleDateString('ru-RU'))
              : plan.source === 'coins'
                ? tr('Куплен за монеты — до {0}.', new Date(plan.expiresAt).toLocaleDateString('ru-RU'))
              : plan.expiresAt
                ? tr('Действует до {0}.', new Date(plan.expiresAt).toLocaleDateString('ru-RU'))
                : tr('Подписка активна.')}
          </Text>
        </Card>
      )}

      <Card style={{ paddingVertical: 4 }}>
        <View style={[styles.row, styles.rowBorder]}>
          <Text style={[styles.cell, { flex: 2 }]} />
          <Text style={[styles.cellHead]}>{tr('Бесплатно')}</Text>
          <Text style={[styles.cellHead, { color: ink('#6B3FB8') }]}>{tr('Плюс')}</Text>
        </View>
        {BENEFITS.map((b, i) => (
          <View key={b.title} style={[styles.row, i < BENEFITS.length - 1 && styles.rowBorder]}>
            <Text style={[styles.cell, { flex: 2, fontWeight: '700' }]}>{tr(b.title)}</Text>
            <Text style={styles.cell}>{b.free}</Text>
            <Text style={[styles.cell, { color: ink('#6B3FB8'), fontWeight: '700' }]}>{tr(b.plus)}</Text>
          </View>
        ))}
      </Card>

      {!plan.plus && !plan.trialUsed && (
        <Card style={styles.trial}>
          <Text style={styles.activeTitle}>{tr('{0} дня бесплатно', TRIAL_DAYS)}</Text>
          <Text style={styles.small}>{tr('Все возможности Плюса без оплаты и без привязки карты. После пробного периода ничего не списывается.')}</Text>
          <Button title={busy ? tr('Подождите…') : tr('Попробовать {0} дня бесплатно', TRIAL_DAYS)} onPress={trial} disabled={busy} />
        </Card>
      )}

      {/* Тарифы и кнопка видны и в бесплатный период — подписку можно найти и оформить заранее */}
      {(!plan.plus || ['free_period', 'coins'].includes(plan.source)) && (
        <>
          <View style={{ gap: 10 }}>
            {PLANS.map((p) => {
              const active = p.id === picked;
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  onPress={() => setPicked(p.id)}
                  style={[styles.plan, active && styles.planActive]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.planTitle}>{tr(p.title)}</Text>
                    <Text style={styles.small}>{tr(p.note)}</Text>
                  </View>
                  <Text style={styles.planPrice}>{p.price}</Text>
                </Pressable>
              );
            })}
          </View>
          {gate ? (
            <ParentalGate
              title={tr('Подписку оформляет взрослый')}
              onCancel={() => setGate(false)}
              onPass={() => {
                setGate(false);
                setNote(tr('Оплата заработает в версии приложения из App Store и Google Play.'));
              }}
            />
          ) : (
            <Button
              title={PAYMENTS_ENABLED ? tr('Оформить Ками Плюс') : tr('Оформить (скоро)')}
              variant={plan.trialUsed ? undefined : 'secondary'}
              onPress={() => setGate(true)}
            />
          )}
          {!!note && <Text style={styles.note}>{note}</Text>}
          <Text style={styles.small}>{tr('При первом оформлении подписки ребёнку — 500 монет в подарок (один раз, пробный период не считается). Подписку оформляет и оплачивает только взрослый.')}</Text>
        </>
      )}
      {plan.parentPlus && !plan.plus && (
        <Card style={styles.active}>
          <Text style={styles.small}>{tr('Подписка оформлена на первого ребёнка в аккаунте. Чтобы Плюс был у всех детей, выберите семейный тариф.')}</Text>
        </Card>
      )}
      {kidsCount > 1 && <Text style={styles.small}>{tr('Детей в аккаунте: {0}. Семейный тариф открывает Плюс всем сразу.', kidsCount)}</Text>}
      {!!onBuyPlusCoins && <PlusCoins plan={plan} coins={coins} onBuy={onBuyPlusCoins} />}
    </ScrollView>
  );
}

let styles;
registerStyles(() => {
  styles = StyleSheet.create({
  wrap: { padding: 20, gap: 16 },
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  backText: { fontSize: 16, fontWeight: '700', color: colors.green },
  hero: { alignItems: 'center', gap: 6 },
  h1: { fontSize: 26, fontWeight: '800', color: colors.text },
  muted: { fontSize: 15, color: colors.muted, textAlign: 'center' },
  small: { fontSize: 13, color: colors.muted },
  trial: { gap: 8, borderColor: '#B07CE8', borderWidth: 2, backgroundColor: surf('#F7F2FD') },
  active: { backgroundColor: surf('#F3ECFC'), borderColor: '#B07CE8', gap: 4 },
  activeTitle: { fontSize: 16, fontWeight: '800', color: ink('#6B3FB8') },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 8 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.track },
  cell: { flex: 1, fontSize: 14, color: colors.text },
  cellHead: { flex: 1, fontSize: 13, fontWeight: '700', color: colors.muted },
  plan: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: radius.lg, borderWidth: 1.5, borderColor: line('#C9D0CB'), backgroundColor: colors.card },
  planActive: { borderWidth: 2, borderColor: '#8E6FD8', backgroundColor: surf('#F3ECFC') },
  planTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  planPrice: { fontSize: 18, fontWeight: '800', color: ink('#6B3FB8') },
  note: { fontSize: 14, color: colors.orangeText, lineHeight: 20 },
});
});
