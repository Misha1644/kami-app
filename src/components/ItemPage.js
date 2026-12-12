// Страница предмета (из профиля): большая картинка, цена и когда вещь последний раз была в магазине.
import CoinBalance from './CoinBalance';
import { useEffect, useState } from 'react';
import { Modal, ScrollView, View, Text, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Kami from './Kami';
import UserAvatar from './UserAvatar';
import { BgSwatch } from './Background';
import { Coin } from './icons';
import { Button } from './ui';
import { colors, radius, ink, registerStyles, surf } from '../theme';
import { tr, itemTitle } from '../i18n';
import { plural } from '../data/content';
import { fmtDate } from '../data/holidays';
import { loadItemHistory } from '../lib/api';
import { MapScenery } from './MapScenery';
import RewardReveal from './RewardReveal';
import { rarityOf } from '../lib/rarity';

const KIND_NAME = { avatar: 'Аватар', bg: 'Фон', color: 'Цвет Ками', hat: 'Головной убор', world: 'Мир', music: 'Музыка' };
const ALWAYS = ['hat', 'world']; // продаются всегда, не по витрине дня

function daysAgo(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const then = Date.UTC(y, m - 1, d);
  const now = new Date();
  return Math.max(1, Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - then) / 86400000));
}

export default function ItemPage({ item, kamiColor, worn, isDefault, onEquip, onClose, owned = true, canBuy = false, coins = 0, onBuy }) {
  const [msg, setMsg] = useState('');
  const [reveal, setReveal] = useState(null); // купленная вещь — крутится, как в магазине
  const rare = rarityOf(item.price);
  const [hist, setHist] = useState(undefined); // undefined — загрузка, null — не получилось
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    loadItemHistory(item.id).then((h) => alive && setHist(h)).catch(() => alive && setHist(null));
    return () => { alive = false; };
  }, [item.id]);

  const art = item.kind === 'avatar' ? <UserAvatar value={item.value} size={150} kamiColor={kamiColor} />
    : item.kind === 'bg' ? <BgSwatch value={item.value} style={styles.bg} />
    : item.kind === 'hat' ? <Kami size={200} color={kamiColor} hat={item.value} />
    : item.kind === 'world' ? <View style={{ width: 280, height: 180, borderRadius: 16, overflow: 'hidden' }}><MapScenery width={280} height={180} points={[]} kind={item.value} dark={false} seed={7} preview /></View>
    : item.kind === 'music' ? <Text style={{ fontSize: 90 }}>🎵</Text>
    : <Kami size={200} color={item.value} hat={null} />;

  let priceLine;
  if (isDefault) priceLine = tr('Есть у всех с самого начала');
  else if (item.retired) priceLine = tr('Снято с продажи — есть только у тех, кто успел купить');
  else if (item.plus_only) priceLine = tr('Только с Ками Плюс');
  else if (item.exclusive || !item.price) priceLine = tr('Награда — в магазине не продаётся');

  let shopLine = null;
  let inShop = false;
  // Головные уборы продаются всегда (не по витрине дня).
  if (ALWAYS.includes(item.kind) && item.price > 0 && !item.exclusive && !item.plus_only) {
    inShop = true;
    shopLine = item.kind === 'hat' ? tr('Головные уборы продаются всегда.') : tr('Эта вещь продаётся всегда.');
  } else if (!isDefault && !item.exclusive && !item.plus_only && !item.retired && item.price > 0) {
    if (hist?.in_shop_today) inShop = true;
    if (hist === undefined) shopLine = tr('Загружаю…');
    else if (!hist) shopLine = tr('Не получилось узнать историю. Проверь интернет.');
    else if (hist.in_shop_today) shopLine = hist.last_day
      ? tr('До этого был в магазине {0}.', fmtDate(hist.last_day))
      : tr('Появился в магазине впервые.');
    else if (hist.last_day) {
      const n = daysAgo(hist.last_day);
      shopLine = tr('Последний раз был в магазине {0} — {1} назад.', fmtDate(hist.last_day), `${n} ${plural(n, tr('день'), tr('дня'), tr('дней'))}`);
    } else shopLine = tr('В магазине ещё не появлялся.');
  }

  async function buy() {
    setBusy(true);
    setMsg('');
    try { await onBuy(item.id); setReveal({ ...item }); } catch (e) { setMsg(tr('Не получилось купить. Проверь интернет.')); }
    setBusy(false);
  }

  async function equip() {
    setBusy(true);
    try { await onEquip(item.kind === 'hat' && worn ? 'hat-off' : item.id); onClose(); } catch (e) { setBusy(false); }
  }

  return (
    <Modal animationType="slide" visible onRequestClose={onClose}>
      <SafeAreaView style={styles.full}>
        <View style={styles.topRow}>
          <Pressable accessibilityRole="button" accessibilityLabel={tr('Назад')} onPress={onClose} hitSlop={8} style={styles.back}>
            <Text style={styles.backText}>‹ {tr('Назад')}</Text>
          </Pressable>
          <CoinBalance />
        </View>
        <ScrollView contentContainerStyle={styles.wrap}>
          <View style={[styles.artBox, rare && { backgroundColor: rare.bg, borderColor: rare.color, borderWidth: 2 }]}>{art}</View>
          <Text style={styles.kind}>{tr(KIND_NAME[item.kind] || '').toUpperCase()}</Text>
          <Text style={styles.title}>{itemTitle(item)}</Text>
          {!!rare && <Text style={[styles.rare, { color: rare.color, backgroundColor: rare.bg }]}>{rare.key === 'legend' ? '✦ ' : '★ '}{rare.label}</Text>}
          <View style={styles.card}>
            <Text style={styles.label}>{tr('Цена')}</Text>
            {priceLine ? <Text style={styles.value}>{priceLine}</Text> : (
              <View style={styles.priceRow} accessible accessibilityLabel={tr('{0} монет', item.price)}>
                <Coin size={22} />
                <Text style={styles.price}>{item.price}</Text>
              </View>
            )}
          </View>
          {inShop && (
            <View style={styles.inShop} accessibilityLiveRegion="polite">
              <Text style={styles.inShopText}>🛍 {tr('Сейчас в магазине')}</Text>
            </View>
          )}
          {!!shopLine && (
            <View style={styles.card}>
              <Text style={styles.label}>{tr('В магазине')}</Text>
              <Text style={styles.value}>{shopLine}</Text>
              {!!hist?.times && <Text style={styles.small}>{tr('Всего был на витрине: {0}', `${hist.times} ${plural(hist.times, tr('раз'), tr('раза'), tr('раз'))}`)}</Text>}
            </View>
          )}
        </ScrollView>
        <View style={styles.bottom}>
          {!!msg && <Text style={styles.msg}>{msg}</Text>}
          {!owned ? (
            canBuy ? (
              coins >= item.price ? (
                <Button title={busy ? tr('Минутку…') : tr('Купить за {0} монет', item.price)} disabled={busy} onPress={buy} />
              ) : (
                <Text style={styles.note}>{tr('Не хватает {0} монет. Занимайся — и монеты накопятся!', item.price - coins)}</Text>
              )
            ) : (
              <Text style={styles.note}>{item.plus_only ? tr('Эта вещь — для Ками Плюс.') : tr('Сейчас этой вещи нет в магазине — загляни позже.')}</Text>
            )
          ) : worn && item.kind !== 'hat' ? (
            <Text style={styles.worn}>✓ {item.kind === 'color' || item.kind === 'hat' ? tr('Надето') : tr('Выбрано')}</Text>
          ) : (
            <Button
              title={busy ? tr('Минутку…') : item.kind === 'hat' && worn ? tr('Снять') : item.kind === 'color' || item.kind === 'hat' ? tr('Надеть') : tr('Выбрать')}
              disabled={busy}
              variant={worn ? 'secondary' : 'primary'}
              onPress={equip}
            />
          )}
        </View>
        {!!reveal && (
          <RewardReveal
            item={reveal}
            kamiColor={kamiColor}
            showPrice
            onEquip={item.kind === 'world' || item.kind === 'music' ? undefined : (id) => onEquip(id)}
            onClose={() => setReveal(null)}
          />
        )}
      </SafeAreaView>
    </Modal>
  );
}

let styles;
registerStyles(() => {
  styles = StyleSheet.create({
  full: { flex: 1, backgroundColor: colors.bg },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 16 },
  back: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 20, alignSelf: 'flex-start' },
  backText: { fontSize: 17, fontWeight: '700', color: colors.green },
  wrap: { padding: 20, paddingTop: 4, gap: 12, alignItems: 'stretch' },
  artBox: { alignItems: 'center', justifyContent: 'center', minHeight: 190, backgroundColor: colors.card, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, padding: 16 },
  bg: { width: '100%', height: 160, borderRadius: radius.lg },
  kind: { fontSize: 13, fontWeight: '800', color: colors.muted, letterSpacing: 0.5, textAlign: 'center', marginTop: 4 },
  title: { fontSize: 26, fontWeight: '900', color: colors.text, textAlign: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 6 },
  label: { fontSize: 13, fontWeight: '800', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.4 },
  value: { fontSize: 17, fontWeight: '700', color: colors.text },
  small: { fontSize: 14, color: colors.muted },
  rare: { alignSelf: 'center', fontSize: 13, fontWeight: '900', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, overflow: 'hidden', letterSpacing: 0.5 },
  msg: { textAlign: 'center', fontSize: 15, fontWeight: '800', color: colors.greenDark, marginBottom: 8 },
  note: { textAlign: 'center', fontSize: 15, fontWeight: '700', color: colors.muted, paddingVertical: 12 },
  inShop: { backgroundColor: surf('#E3F5EC'), borderRadius: radius.lg, borderWidth: 2, borderColor: colors.green, paddingVertical: 12, alignItems: 'center' },
  inShopText: { fontSize: 18, fontWeight: '900', color: colors.greenDark },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  price: { fontSize: 24, fontWeight: '900', color: ink('#7A5200') },
  bottom: { padding: 20, paddingBottom: 24 },
  worn: { textAlign: 'center', fontSize: 17, fontWeight: '800', color: colors.green, paddingVertical: 14 },
});
});
