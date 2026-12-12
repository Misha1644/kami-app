// Открытие сундука — рулетка как в CS: лента вещей прокручивается и останавливается
// на выигрыше под жёлтым указателем. Что выпало, решает сервер (open_chest) ДО прокрутки;
// лента вокруг выигрыша — просто для красоты. Шансы — по ссылке «Шансы выпадения» внизу экрана
// (их обязательно показывать: правила App Store / Google Play для случайных наград).
import CoinBalance from '../components/CoinBalance';
import { MapScenery } from '../components/MapScenery';
import { rarityOf } from '../lib/rarity';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, View, Text, StyleSheet, Animated, Easing } from 'react-native';
import Chest from '../components/Chest';
import RewardReveal from '../components/RewardReveal';
import Kami from '../components/Kami';
import UserAvatar from '../components/UserAvatar';
import { BgSwatch } from '../components/Background';
import { Coin } from '../components/icons';
import { Button } from '../components/ui';
import { colors, radius, ink, line, registerStyles, surf } from '../theme';
import { plural } from '../data/content';
import { tr, itemTitle } from '../i18n';

const INFO = {
  lesson: {
    title: 'Сундук за урок',
    odds: 'Шансы: 88,5% — от 1 до 15 монет · 10% — вещь дешевле 400 монет · 1,5% — дорогая вещь от 400.',
  },
  skin: {
    title: 'Сундук со скинами',
    odds: 'Шансы: 98,5% — вещь дешевле 400 монет · 1,5% — дорогая вещь от 400. Вещей, которые уже есть, не бывает. Если все вещи дешевле 400 уже собраны — вернём 600 монет.',
  },
};

// Повышенный шанс вещи в сундуке за урок (новичкам — первые 7 дней, вернувшимся — 3 дня).
const BOOST_ODDS = 'Шансы сейчас: 73,5% — от 1 до 15 монет · 25% — вещь дешевле 400 монет · 1,5% — дорогая вещь от 400.';
const BOOST_TITLE = { new: '🎁 Бонус новичка: шанс вещи 25% вместо 10%', back: '🎁 С возвращением! Шанс вещи 25% вместо 10%' };

const KIND_RU = { avatar: 'Аватар', color: 'Цвет Ками', bg: 'Фон', hat: 'Головной убор', world: 'Мир' };
const TILE = 100;      // ширина плитки
const GAP = 8;
const STEP = TILE + GAP;
const COUNT = 46;      // плиток в ленте
const WIN_AT = 40;     // на какой плитке остановится
const SPIN_MS = 5200;

// Редкость — цвет полоски снизу; та же шкала, что в магазине (обычное … легендарное).
function rarity(tile) {
  if (tile.type === 'coins') return { color: '#98A2B3', label: tr('монеты') };
  const r = rarityOf(tile.item.price);
  return r ? { color: r.color, label: r.label.toLowerCase() } : { color: '#98A2B3', label: '' };
}

const pick = (list) => list[Math.floor(Math.random() * list.length)];

// Лента: случайные плитки + выигрыш на позиции WIN_AT.
function buildStrip(type, items, win) {
  const regular = items.filter((i) => i.price < 400);
  const legendary = items.filter((i) => i.price >= 400);
  const tiles = [];
  for (let i = 0; i < COUNT; i++) {
    if (i === WIN_AT) { tiles.push(win); continue; }
    const r = Math.random();
    if (type === 'lesson' && r < 0.68) tiles.push({ type: 'coins', amount: 1 + Math.floor(Math.random() * 15) });
    else if (legendary.length && r > 0.9) tiles.push({ type: 'item', item: pick(legendary) });
    else if (regular.length) tiles.push({ type: 'item', item: pick(regular) });
    else tiles.push({ type: 'coins', amount: 1 + Math.floor(Math.random() * 15) });
  }
  return tiles;
}

function TileArt({ tile, big }) {
  const s = big ? 1.6 : 1;
  if (tile.type === 'coins') {
    return (
      <View style={styles.coinArt}>
        <Coin size={30 * s} />
        <Text style={[styles.coinAmount, big && { fontSize: 34 }]}>+{tile.amount}</Text>
      </View>
    );
  }
  const it = tile.item;
  if (it.kind === 'avatar') return <UserAvatar value={it.value} size={56 * s} />;
  if (it.kind === 'color') return <Kami size={64 * s} color={it.value} hat={null} />;
  if (it.kind === 'hat') return <Kami size={64 * s} hat={it.value} />;
  if (it.kind === 'world') return <View style={{ width: 72 * s, height: 46 * s, borderRadius: 8, overflow: 'hidden' }}><MapScenery width={72 * s} height={46 * s} points={[]} kind={it.value} dark={false} seed={7} preview /></View>;
  return <BgSwatch value={it.value} style={{ width: 72 * s, height: 46 * s, borderRadius: 8, borderWidth: 1, borderColor: colors.border }} />;
}

function Tile({ tile }) {
  const r = rarity(tile);
  return (
    <View style={styles.tile}>
      <View style={styles.tileArt}><TileArt tile={tile} /></View>
      <Text style={styles.tileName} numberOfLines={1}>
        {tile.type === 'coins' ? tr('Монеты') : itemTitle(tile.item)}
      </Text>
      <View style={[styles.rarityBar, { backgroundColor: r.color }]} />
    </View>
  );
}

export default function ChestScreen({ type, left, shopItems = [], onOpen, onEquip, onClose, boost }) {
  const [phase, setPhase] = useState('ready'); // ready | spinning | opened
  const [showOdds, setShowOdds] = useState(false);
  const [strip, setStrip] = useState([]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [equipped, setEquipped] = useState(false);
  const [width, setWidth] = useState(0);
  const [reveal, setReveal] = useState(null); // выигрыш (вещь или монеты) — показываем большой анимацией
  const offset = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0)).current;
  const doneRef = useRef(false);
  const winRef = useRef(null);

  // Пул вещей для ленты: всё, что можно выиграть (не подписка, не бесплатное).
  const pool = shopItems.filter((i) => ['avatar', 'color', 'hat', 'world'].includes(i.kind) && i.price > 0 && !i.plus_only && !i.exclusive && !i.retired);

  // Пока не крутили — показываем ленту-превью.
  useEffect(() => {
    if (phase === 'ready' && pool.length) setStrip(buildStrip(type, pool, { type: 'coins', amount: 15 }));
  }, [phase, type, shopItems.length]);

  function finish() {
    if (doneRef.current) return;
    doneRef.current = true;
    setPhase('opened');
    if (winRef.current) setReveal(winRef.current);
    pop.setValue(0);
    Animated.spring(pop, { toValue: 1, friction: 5, useNativeDriver: false }).start();
  }

  async function spin() {
    if (phase !== 'ready') return;
    setError('');
    setEquipped(false);
    let res;
    try {
      res = await onOpen(type);
    } catch (e) {
      setError(e.message);
      return;
    }
    const full = res.item && (pool.find((i) => i.id === res.item.id) || { ...res.item, title_ru: res.item.title });
    const win = res.type === 'coins' ? { type: 'coins', amount: res.amount } : { type: 'item', item: full };
    setResult(res);
    // Что показать большой анимацией после рулетки: вещь или монеты.
    winRef.current = win.type === 'item'
      ? win.item
      : { id: `coins-${Date.now()}`, kind: 'pack', coins: res.amount, headline: tr('МОНЕТЫ!') };
    setStrip(buildStrip(type, pool, win));
    setPhase('spinning');
    doneRef.current = false;

    // Остановиться так, чтобы выигрыш оказался под указателем (с небольшим случайным сдвигом).
    const center = (width || 340) / 2;
    const jitter = (Math.random() - 0.5) * (TILE * 0.6);
    const target = -(WIN_AT * STEP + TILE / 2 - center + jitter);
    offset.setValue(0);
    Animated.timing(offset, {
      toValue: target,
      duration: SPIN_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(() => finish());
    setTimeout(finish, SPIN_MS + 400); // на случай, если анимация не сообщит о конце
  }

  function again() {
    offset.setValue(0);
    setResult(null);
    setPhase('ready');
  }

  const item = result?.item;
  const legendary = !!result?.legendary;
  const remaining = result ? (type === 'lesson' ? result.chests_lesson : result.chests_skin) : left;
  const win = strip[WIN_AT];

  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      {reveal && (
        <RewardReveal
          item={reveal}
          intro="flash"
          showPrice
          onEquip={async (id) => { await onEquip(id); setEquipped(true); }}
          onClose={() => setReveal(null)}
        />
      )}
      <View style={styles.header}>
        <Chest type={type} open={phase === 'opened'} size={72} />
        <View style={{ flex: 1 }}>
          <Text style={styles.h1}>{tr(INFO[type].title)}</Text>
          <Text style={styles.small}>
            {plural(remaining, tr('Остался'), tr('Осталось'), tr('Осталось'))} {remaining} {plural(remaining, tr('сундук'), tr('сундука'), tr('сундуков'))}
          </Text>
        </View>
        <CoinBalance />
      </View>

      {/* Рулетка */}
      <View style={styles.roulette} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <Animated.View style={[styles.strip, { transform: [{ translateX: offset }] }]}>
          {strip.map((t, i) => <Tile key={i} tile={t} />)}
        </Animated.View>
        <View pointerEvents="none" style={styles.fadeLeft} />
        <View pointerEvents="none" style={styles.fadeRight} />
        <View pointerEvents="none" style={styles.marker} />
        <View pointerEvents="none" style={styles.markerTop} />
      </View>

      {/* Результат */}
      {phase === 'opened' && win && (
        <Animated.View style={[styles.reward, legendary && styles.rewardLegend, { transform: [{ scale: pop }] }]}>
          {legendary && <Text style={styles.legend}>{tr('★ РЕДКОЕ — ШАНС 1,5% ★')}</Text>}
          <TileArt tile={win} big />
          {win.type === 'coins' ? (
            <Text style={styles.itemTitle}>{win.amount} {plural(win.amount, tr('монета'), tr('монеты'), tr('монет'))}</Text>
          ) : (
            <>
              <Text style={styles.itemKind}>{tr(KIND_RU[item.kind])} · {rarity(win).label}</Text>
              <Text style={styles.itemTitle}>{itemTitle(item)}</Text>
              <View style={styles.price}><Coin size={16} /><Text style={styles.small}>{tr('стоит {0}', item.price)}</Text></View>
            </>
          )}
        </Animated.View>
      )}
      {phase === 'spinning' && <Text style={styles.spinning}>{tr('Крутится…')}</Text>}
      {!!error && <Text style={styles.error}>{error}</Text>}

      <View style={{ gap: 10, marginTop: 'auto' }}>
        {phase === 'ready' && <Button title={tr('Крутить!')} onPress={spin} disabled={!pool.length || remaining < 1} />}
        {phase === 'opened' && item && !equipped && (
          <Button
            title={item.kind === 'color' ? tr('Надеть на Ками') : tr('Поставить')}
            onPress={async () => {
              try { await onEquip(item.id); setEquipped(true); } catch (e) { setError(e.message); }
            }}
          />
        )}
        {phase === 'opened' && remaining > 0 && (
          <Button title={tr('Крутить ещё ({0})', remaining)} variant={item && !equipped ? 'secondary' : 'primary'} onPress={again} />
        )}
        {phase !== 'spinning' && <Button title={tr('Готово')} variant="secondary" onPress={onClose} />}
        <Text
          style={styles.oddsLink}
          onPress={() => setShowOdds((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ expanded: showOdds }}
        >
          {tr('Шансы выпадения')} {showOdds ? '▴' : 'ⓘ'}
        </Text>
        {showOdds && <Text style={styles.odds}>{tr(type === 'lesson' && BOOST_TITLE[boost] ? BOOST_ODDS : INFO[type].odds)}</Text>}
      </View>
    </ScrollView>
  );
}

let styles;
registerStyles(() => {
  styles = StyleSheet.create({
  wrap: { flexGrow: 1, padding: 20, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  h1: { fontSize: 22, fontWeight: '800', color: colors.text },
  small: { fontSize: 14, color: colors.muted },
  roulette: { height: 150, borderRadius: radius.lg, backgroundColor: '#1D2433', overflow: 'hidden', justifyContent: 'center' },
  strip: { flexDirection: 'row', gap: GAP, paddingHorizontal: 0 },
  tile: { width: TILE, height: 122, borderRadius: 10, backgroundColor: '#2B3447', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, overflow: 'hidden' },
  tileArt: { height: 70, alignItems: 'center', justifyContent: 'center' },
  tileName: { fontSize: 11, fontWeight: '700', color: '#E4E7EC', paddingHorizontal: 4 },
  rarityBar: { height: 6, alignSelf: 'stretch' },
  coinArt: { alignItems: 'center', gap: 2 },
  coinAmount: { fontSize: 16, fontWeight: '800', color: '#FDE68A' },
  fadeLeft: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 40, backgroundColor: 'rgba(29,36,51,0.6)' },
  fadeRight: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 40, backgroundColor: 'rgba(29,36,51,0.6)' },
  marker: { position: 'absolute', left: '50%', top: 0, bottom: 0, width: 3, marginLeft: -1.5, backgroundColor: '#F5C443' },
  markerTop: { position: 'absolute', left: '50%', top: -2, marginLeft: -9, width: 18, height: 12, backgroundColor: '#F5C443', borderBottomLeftRadius: 9, borderBottomRightRadius: 9 },
  spinning: { fontSize: 16, fontWeight: '700', color: colors.muted, textAlign: 'center' },
  reward: { alignItems: 'center', gap: 6, padding: 16, borderRadius: radius.lg, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  rewardLegend: { borderColor: line('#F5C443'), borderWidth: 3, backgroundColor: surf('#FFFBEB') },
  legend: { fontSize: 14, fontWeight: '800', letterSpacing: 1, color: ink('#B54708') },
  itemKind: { fontSize: 13, fontWeight: '700', color: colors.muted },
  itemTitle: { fontSize: 20, fontWeight: '800', color: colors.text },
  price: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  error: { fontSize: 14, color: colors.danger, textAlign: 'center' },
  oddsLink: { fontSize: 13, fontWeight: '700', color: colors.muted, textAlign: 'center', paddingVertical: 8, textDecorationLine: 'underline' },
  odds: { fontSize: 12, color: colors.muted, textAlign: 'center', lineHeight: 17 },
  boost: { fontSize: 14, fontWeight: '800', color: ink('#9A4A10'), backgroundColor: surf('#FDEBD9'), borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, textAlign: 'center', overflow: 'hidden' },
});
});
