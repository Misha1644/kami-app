// «Все предметы»: каталог всех вещей магазина — по типам, с поиском, сортировкой и фильтрами.
import CoinBalance from '../components/CoinBalance';
import { useMemo, useState, useEffect } from 'react';
import { Modal, ScrollView, View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Kami from '../components/Kami';
import UserAvatar from '../components/UserAvatar';
import { BgSwatch } from '../components/Background';
import { MapScenery, WORLDS } from '../components/MapScenery';
import { Coin } from '../components/icons';
import ItemPage from '../components/ItemPage';
import { colors, radius, ink, registerStyles, surf } from '../theme';
import { tr, itemTitle } from '../i18n';
import { rarityOf } from '../lib/rarity';
import { loadItemsLastSeen } from '../lib/api';

const KINDS = [
  { id: 'all', title: 'Все' },
  { id: 'color', title: 'Цвет Ками' },
  { id: 'avatar', title: 'Аватары' },
  { id: 'hat', title: 'Головные уборы' },
  { id: 'world', title: 'Миры' },
];
const SORTS = [
  { id: 'expensive', title: 'Сначала дорогие' },
  { id: 'cheap', title: 'Сначала дешёвые' },
  { id: 'new', title: 'Сначала новые' },
  { id: 'away', title: 'Давно не было в магазине' },
  { id: 'name', title: 'По названию' },
];
const SHOW = [
  { id: 'all', title: 'Все вещи' },
  { id: 'mine', title: 'Есть у меня' },
  { id: 'notmine', title: 'Нет у меня' },
  { id: 'inshop', title: 'Сейчас в магазине' },
];
const PRICE = [
  { id: 'any', title: 'Любая' },
  { id: 'common', title: 'Обычные' },
  { id: 'uncommon', title: 'Необычные' },
  { id: 'rare', title: 'Редкие' },
  { id: 'epic', title: 'Эпические' },
  { id: 'mythic', title: 'Мифические' },
  { id: 'legend', title: 'Легендарные' },
  { id: 'reward', title: 'Награды' },
  { id: 'plus', title: 'С Плюсом' },
];
const ALWAYS = ['hat', 'world']; // продаются всегда, не по витрине дня
const DEFAULTS = ['color-green', 'avatar-person', 'bg-default'];

function Chips({ items, value, onChange, label }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.rowLabel}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {items.map((c) => {
          const on = value === c.id;
          return (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => onChange(c.id)}
              style={[styles.chip, on && styles.chipOn]}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{tr(c.title)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

export default function CatalogScreen({ shop, student, plan, kamiColor, world, onBuy, onEquip, onSelectWorld, onClose }) {
  const [kind, setKind] = useState('all');
  const [sort, setSort] = useState('expensive');
  const [show, setShow] = useState('all');
  const [price, setPrice] = useState('any');
  const [query, setQuery] = useState('');
  const [seen, setSeen] = useState({}); // { id: { last, times } }
  const [page, setPage] = useState(null);
  const [showFilters, setShowFilters] = useState(false); // сортировка и фильтры свёрнуты, чтобы вещи были видны сразу
  useEffect(() => { loadItemsLastSeen().then(setSeen).catch(() => {}); }, []);

  const rot = shop.rotation || {};
  const freeWorld = (i) => i.kind === 'world' && WORLDS.some((w) => w.free && w.id === i.value);
  const owned = (i) => DEFAULTS.includes(i.id) || shop.owned.has(i.id) || freeWorld(i);
  const inShop = (i) => !i.retired && (i.plus_only ? !!plan?.plus : ALWAYS.includes(i.kind) ? i.price > 0 : !!rot[i.id]);
  const wornNow = (i) => ({
    color: student.kami_color, avatar: student.avatar, bg: student.bg, hat: student.hat,
  }[i.kind] === i.id) || (i.kind === 'world' && i.value === world);

  const all = useMemo(
    // снятые с продажи — только если вещь уже есть у тебя
    () => shop.items.filter((i) => KINDS.some((k) => k.id === i.kind) && !i.id.endsWith('-off') && (!i.retired || shop.owned.has(i.id))),
    [shop.items, shop.owned],
  );
  const filtersOn = kind !== 'all' || show !== 'all' || price !== 'any' || sort !== 'expensive' || !!query.trim();

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    let res = all.filter((i) => (kind === 'all' || i.kind === kind)
      && (!q || itemTitle(i).toLowerCase().includes(q) || (i.title_ru || '').toLowerCase().includes(q))
      && (show === 'all' || (show === 'mine' && owned(i)) || (show === 'notmine' && !owned(i)) || (show === 'inshop' && inShop(i)))
      && (price === 'any'
        || (['common', 'uncommon', 'rare', 'epic', 'legend', 'mythic'].includes(price) && rarityOf(i.price)?.key === price)
        || (price === 'reward' && (i.exclusive || (!i.price && !i.plus_only && !DEFAULTS.includes(i.id))))
        || (price === 'plus' && i.plus_only)));
    const lastOf = (i) => seen[i.id]?.last || '';
    const cmp = {
      expensive: (a, b) => b.price - a.price,
      cheap: (a, b) => a.price - b.price,
      new: (a, b) => String(b.added_at || '').localeCompare(String(a.added_at || '')),
      away: (a, b) => (inShop(a) - inShop(b)) || lastOf(a).localeCompare(lastOf(b)) || b.price - a.price,
      name: (a, b) => itemTitle(a).localeCompare(itemTitle(b)),
    }[sort];
    return res.sort((a, b) => cmp(a, b) || a.sort - b.sort);
  }, [all, kind, sort, show, price, query, seen, shop.owned, plan?.plus]);

  function reset() { setKind('all'); setShow('all'); setPrice('any'); setSort('expensive'); setQuery(''); }

  function art(i) {
    if (i.kind === 'avatar') return <UserAvatar value={i.value} size={56} kamiColor={kamiColor} />;
    if (i.kind === 'bg') return <BgSwatch value={i.value} style={styles.bgArt} />;
    if (i.kind === 'hat') return <Kami size={70} color={kamiColor} hat={i.value} />;
    if (i.kind === 'world') return <View style={styles.worldArt}><MapScenery width={84} height={56} points={[]} kind={i.value} dark={false} seed={7} preview /></View>;
    return <Kami size={70} color={i.value} hat={null} />;
  }

  function card(i) {
    const r = rarityOf(i.price);
    const mine = owned(i);
    return (
      <Pressable
        key={i.id}
        accessibilityRole="button"
        accessibilityLabel={`${itemTitle(i)}, ${i.price ? tr('{0} монет', i.price) : ''}${mine ? `, ${tr('есть у тебя')}` : ''}`}
        onPress={() => setPage(i)}
        style={({ pressed }) => [styles.card, r && { borderColor: r.color, backgroundColor: r.bg }, pressed && { opacity: 0.8 }]}
      >
        <View style={styles.artBox}>{art(i)}</View>
        <Text style={styles.cardTitle} numberOfLines={2}>{itemTitle(i)}</Text>
        {i.price > 0 ? (
          <View style={styles.priceRow}><Coin size={12} /><Text style={styles.price}>{i.price.toLocaleString('ru-RU')}</Text></View>
        ) : (
          <Text style={styles.free}>{i.plus_only ? tr('С Плюсом') : DEFAULTS.includes(i.id) || freeWorld(i) ? tr('Бесплатно') : tr('Награда')}</Text>
        )}
        <View style={styles.badges}>
          {mine && <Text style={[styles.badge, styles.badgeMine]}>✓ {tr('Есть')}</Text>}
          {!mine && inShop(i) && <Text style={[styles.badge, styles.badgeShop]}>🛍</Text>}
          {!!r && <Text style={[styles.badge, { color: r.color, backgroundColor: surf('#FFFFFF') }]}>{r.short}</Text>}
        </View>
      </Pressable>
    );
  }

  const sections = kind === 'all'
    ? KINDS.slice(1).map((k) => ({ ...k, items: list.filter((i) => i.kind === k.id) })).filter((s) => s.items.length)
    : [{ ...KINDS.find((k) => k.id === kind), items: list }];

  return (
    <Modal animationType="slide" visible onRequestClose={onClose}>
      <SafeAreaView style={styles.full}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel={tr('Назад')} onPress={onClose} hitSlop={8} style={styles.back}>
            <Text style={styles.backText}>‹ {tr('Назад')}</Text>
          </Pressable>
          <Text style={styles.title}>{tr('Все предметы')}</Text>
          <Text style={styles.count}>{list.length}</Text>
          <CoinBalance />
        </View>
        <ScrollView contentContainerStyle={styles.wrap} keyboardShouldPersistTaps="handled">
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={tr('Найти по названию')}
            placeholderTextColor="#8A928E"
            style={styles.search}
            returnKeyType="search"
            clearButtonMode="while-editing"
            accessibilityLabel={tr('Найти по названию')}
          />
          <Chips label={tr('Тип')} items={KINDS} value={kind} onChange={setKind} />
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showFilters }}
            onPress={() => setShowFilters((v) => !v)}
            style={styles.filterBtn}
          >
            <Text style={styles.filterBtnText}>
              {showFilters ? '▴ ' : '▾ '}{tr('Сортировка и фильтры')}
              {(sort !== 'expensive' || show !== 'all' || price !== 'any') ? ` · ${[sort !== 'expensive', show !== 'all', price !== 'any'].filter(Boolean).length}` : ''}
            </Text>
            <Text style={styles.filterNow} numberOfLines={1}>{tr(SORTS.find((x) => x.id === sort).title)}</Text>
          </Pressable>
          {showFilters && (
            <>
              <Chips label={tr('Сортировка')} items={SORTS} value={sort} onChange={setSort} />
              <Chips label={tr('Показать')} items={SHOW} value={show} onChange={setShow} />
              <Chips label={tr('Редкость')} items={PRICE} value={price} onChange={setPrice} />
            </>
          )}
          {filtersOn && (
            <Pressable accessibilityRole="button" onPress={reset} style={styles.reset}>
              <Text style={styles.resetText}>{tr('Сбросить фильтры')}</Text>
            </Pressable>
          )}
          {!list.length && (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>{tr('Ничего не нашлось. Попробуй другие фильтры.')}</Text>
            </View>
          )}
          {sections.map((s) => (
            <View key={s.id} style={{ gap: 8 }}>
              <Text style={styles.h2}>{tr(s.title)} <Text style={styles.h2count}>{s.items.length}</Text></Text>
              <View style={styles.grid}>{s.items.map(card)}</View>
            </View>
          ))}
        </ScrollView>
        {!!page && (
          <ItemPage
            item={page}
            kamiColor={kamiColor}
            isDefault={DEFAULTS.includes(page.id) || freeWorld(page)}
            owned={owned(page)}
            worn={wornNow(page)}
            canBuy={inShop(page) && !owned(page) && page.price > 0 && (!page.plus_only || !!plan?.plus)}
            coins={student.coins}
            onBuy={onBuy}
            onEquip={(id) => (page.kind === 'world' ? Promise.resolve(onSelectWorld(page.value)) : onEquip(id))}
            onClose={() => setPage(null)}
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
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 8 },
  back: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  backText: { fontSize: 17, fontWeight: '700', color: colors.green },
  title: { flex: 1, fontSize: 20, fontWeight: '900', color: colors.text },
  count: { fontSize: 15, fontWeight: '800', color: colors.muted, paddingHorizontal: 4 },
  wrap: { padding: 16, paddingTop: 4, gap: 14, paddingBottom: 40 },
  search: { minHeight: 46, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.card, paddingHorizontal: 14, fontSize: 16, color: colors.text },
  rowLabel: { fontSize: 13, fontWeight: '800', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.4 },
  chips: { gap: 8, paddingRight: 16 },
  chip: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.card },
  chipOn: { borderColor: colors.green, backgroundColor: surf('#E3F5EC') },
  chipText: { fontSize: 14, fontWeight: '700', color: colors.text },
  chipTextOn: { color: colors.greenDark },
  filterBtn: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 14, borderRadius: radius.lg, backgroundColor: colors.card, borderWidth: 2, borderColor: colors.border },
  filterBtnText: { fontSize: 15, fontWeight: '800', color: colors.text },
  filterNow: { flexShrink: 1, fontSize: 13, color: colors.muted },
  reset: { alignSelf: 'flex-start', paddingVertical: 12 },
  resetText: { fontSize: 15, fontWeight: '800', color: colors.green },
  empty: { padding: 24, alignItems: 'center' },
  emptyText: { fontSize: 15, color: colors.muted, textAlign: 'center' },
  h2: { fontSize: 18, fontWeight: '900', color: colors.text, marginTop: 6 },
  h2count: { fontSize: 15, fontWeight: '700', color: colors.muted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { width: '31.5%', backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.border, padding: 8, alignItems: 'center', gap: 4 },
  artBox: { height: 64, alignItems: 'center', justifyContent: 'center' },
  worldArt: { width: 84, height: 56, borderRadius: 8, overflow: 'hidden' },
  bgArt: { width: 64, height: 48, borderRadius: 8, borderWidth: 1, borderColor: colors.border },
  cardTitle: { fontSize: 12, fontWeight: '800', color: colors.text, textAlign: 'center', minHeight: 30 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  price: { fontSize: 12, fontWeight: '800', color: ink('#7A5200') },
  free: { fontSize: 11, fontWeight: '700', color: colors.muted },
  badges: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 4, minHeight: 18 },
  badge: { fontSize: 11, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999, overflow: 'hidden' },
  badgeMine: { color: colors.greenDark, backgroundColor: surf('#E3F5EC') },
  badgeShop: { backgroundColor: surf('#FFF4CC') },
});
});
