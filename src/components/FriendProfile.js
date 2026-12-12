// Профиль друга (или свой) — открывается из лиги нажатием на строку.
// Видно только: аватар рядом с ником, уровень, очки лиги за эту неделю и вещи, которые у него есть.
// Сервер (friend_profile) отдаёт профиль только друзьям — чужой открыть нельзя.
import { useEffect, useState } from 'react';
import { Modal, ScrollView, View, Text, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import UserAvatar from './UserAvatar';
import Kami from './Kami';
import { MapScenery } from './MapScenery';
import { colors, radius, registerStyles } from '../theme';
import { tr, itemTitle } from '../i18n';
import { rarityOf } from '../lib/rarity';

const KINDS = [
  { kind: 'color', title: '🎨 Цвет Ками' },
  { kind: 'avatar', title: '🙂 Аватары' },
  { kind: 'hat', title: '🧢 Головные уборы' },
  { kind: 'world', title: '🗺 Миры' },
];

function Art({ item, kamiColor }) {
  if (item.kind === 'avatar') return <UserAvatar value={item.value} size={52} kamiColor={kamiColor} />;
  if (item.kind === 'hat') return <Kami size={56} color={kamiColor} hat={item.value} />;
  if (item.kind === 'world') {
    return (
      <View style={styles.world}>
        <MapScenery width={72} height={46} points={[]} kind={item.value} dark={false} seed={7} preview />
      </View>
    );
  }
  return <Kami size={56} color={item.value} hat={null} />;
}

export default function FriendProfile({ otherId, load, onClose }) {
  const [p, setP] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    load(otherId).then((d) => alive && setP(d)).catch((e) => alive && setError(e.message));
    return () => { alive = false; };
  }, [otherId]);

  const items = p?.items || [];
  return (
    <Modal animationType="slide" visible onRequestClose={onClose}>
      <SafeAreaView style={styles.full}>
        <Pressable accessibilityRole="button" accessibilityLabel={tr('Назад')} onPress={onClose} hitSlop={8} style={styles.back}>
          <Text style={styles.backText}>‹ {tr('Назад')}</Text>
        </Pressable>
        {!p && !error && <ActivityIndicator style={{ marginTop: 40 }} color={colors.green} />}
        {!!error && <Text style={styles.error}>{error}</Text>}
        {!!p && (
          <ScrollView contentContainerStyle={styles.wrap}>
            <View style={styles.head}>
              <UserAvatar value={p.avatar || 'person'} size={72} kamiColor={p.kami_color} hat={p.hat || null} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.name} numberOfLines={1}>{p.nickname || tr('Без имени')}{p.me ? ` · ${tr('ты')}` : ''}</Text>
                <Text style={styles.small}>🎓 {tr('Уровень {0}', p.level)}</Text>
              </View>
            </View>
            <View style={styles.score} accessible accessibilityLabel={tr('Очков в лиге за неделю: {0}', p.week_score)}>
              <Text style={styles.scoreNum}>🏆 {p.week_score}</Text>
              <Text style={styles.small}>{tr('очков в лиге за эту неделю')}</Text>
            </View>

            <Text style={styles.h2}>{tr('Вещи')} · {items.length}</Text>
            {items.length === 0 && (
              <Text style={styles.small}>{p.me ? tr('Пока нет купленных вещей.') : tr('У друга пока нет купленных вещей.')}</Text>
            )}
            {KINDS.map(({ kind, title }) => {
              const list = items.filter((i) => i.kind === kind);
              if (!list.length) return null;
              return (
                <View key={kind} style={{ gap: 8 }}>
                  <Text style={styles.h3}>{tr(title)}</Text>
                  <View style={styles.grid}>
                    {list.map((i) => {
                      const r = rarityOf(i.price);
                      return (
                        <View key={i.id} style={[styles.card, r && { backgroundColor: r.bg, borderColor: r.color }]}>
                          <Art item={i} kamiColor={p.kami_color} />
                          <Text style={styles.itemTitle} numberOfLines={1}>{itemTitle(i)}</Text>
                        </View>
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </ScrollView>
        )}
      </SafeAreaView>
    </Modal>
  );
}

let styles;
registerStyles(() => {
  styles = StyleSheet.create({
    full: { flex: 1, backgroundColor: colors.bg },
    back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: 20 },
    backText: { fontSize: 16, fontWeight: '700', color: colors.green },
    wrap: { padding: 20, paddingTop: 4, gap: 14 },
    head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    name: { fontSize: 24, fontWeight: '900', color: colors.text },
    small: { fontSize: 14, color: colors.muted },
    error: { fontSize: 15, color: colors.danger, padding: 20 },
    score: { padding: 14, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, gap: 2 },
    scoreNum: { fontSize: 28, fontWeight: '900', color: colors.text },
    h2: { fontSize: 18, fontWeight: '800', color: colors.text },
    h3: { fontSize: 15, fontWeight: '800', color: colors.text },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    card: { width: '31%', alignItems: 'center', gap: 4, paddingVertical: 10, paddingHorizontal: 4, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    itemTitle: { fontSize: 12, fontWeight: '700', color: colors.text, textAlign: 'center' },
    world: { width: 72, height: 46, borderRadius: 8, overflow: 'hidden' },
  });
});
