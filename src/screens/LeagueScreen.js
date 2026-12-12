// Лига друзей: кто за неделю дал больше верных ответов. Только друзья по коду — общего рейтинга нет.
// Неделя — с понедельника по воскресенье. За прошлую неделю: 1-е место — сундук со скинами, 2–3-е — сундук за урок.
// Внизу — задания дня (как в Duolingo): три задания с монетами, за все три — сундук за урок и заморозка серии
// (12 дек: заменили ежедневную награду и награду за серию).
// Задания видны и тем, у кого друзья выключены.
import CoinBalance, { coinRow } from '../components/CoinBalance';
import { useEffect, useState } from 'react';
import { ScrollView, View, Text, Pressable, StyleSheet } from 'react-native';
import UserAvatar from '../components/UserAvatar';
import RewardReveal from '../components/RewardReveal';
import FriendProfile from '../components/FriendProfile';
import { Button, ProgressBar } from '../components/ui';
import { Coin } from '../components/icons';
import Chest from '../components/Chest';
import haptic from '../lib/haptics';
import { colors, radius, line, registerStyles, surf } from '../theme';
import { plural } from '../data/content';
import { tr } from '../i18n';

const MEDAL = ['🥇', '🥈', '🥉'];

// Названия заданий дня (id приходят с сервера, см. quest_pool в миграции 040).
const QUEST_TITLE = {
  lesson2: 'Пройди 2 урока',
  lesson3: 'Пройди 3 урока',
  lesson4: 'Пройди 4 урока',
  answers20: 'Дай 20 верных ответов',
  answers35: 'Дай 35 верных ответов',
  answers60: 'Дай 60 верных ответов',
  learn3: 'Выучи 3 новых слова',
  learn5: 'Выучи 5 новых слов',
  learn8: 'Выучи 8 новых слов',
  classroom8: 'Повтори 8 фраз для школы',
  classroom12: 'Повтори 12 фраз для школы',
};

function hoursLeft(at) {
  return Math.max(1, Math.ceil((new Date(at) - Date.now()) / 3600000));
}

// Задания дня — показываются на главной (там их видно сразу).
export function Quests({ quests, onClaim }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const [bonus, setBonus] = useState(false);
  if (!quests?.quests) return null;
  const list = quests.quests;
  const doneCount = list.filter((q) => q.claimed).length;
  async function claim(id) {
    setBusy(id); setError('');
    try {
      const res = await onClaim(id);
      haptic.success();
      if (res?.bonus_chest) setBonus(true);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }
  return (
    <View style={styles.quests}>
      <View style={styles.questsHead}>
        <Text style={styles.h2}>🎯 {tr('Задания дня')}</Text>
        <Text style={styles.small}>{tr('Новые через {0} ч', hoursLeft(quests.resets_at))}</Text>
      </View>
      {list.map((q) => {
        const ready = !q.claimed && q.progress >= q.target;
        return (
          <View key={q.id} style={[styles.quest, ready && styles.questReady]} accessible accessibilityLabel={`${tr(QUEST_TITLE[q.id] || q.id)}. ${q.progress} / ${q.target}. ${q.claimed ? tr('Получено') : tr('Награда: {0} монет', q.reward)}`}>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={styles.questTitle}>{tr(QUEST_TITLE[q.id] || q.id)}</Text>
              <Text style={styles.questLeague}>{tr('🏆 +20 очков в лигу')}</Text>
              <View style={styles.questBarRow}>
                <View style={{ flex: 1 }}><ProgressBar value={q.progress / q.target} /></View>
                <Text style={styles.questCount}>{q.progress}/{q.target}</Text>
              </View>
            </View>
            {q.claimed ? (
              <Text style={styles.questDone}>✓ {tr('Получено')}</Text>
            ) : ready ? (
              <Pressable accessibilityRole="button" disabled={busy === q.id} onPress={() => claim(q.id)} style={[styles.questClaim, busy === q.id && { opacity: 0.6 }]}>
                <Coin size={18} />
                <Text style={styles.questClaimText}>{tr('Забрать +{0}', q.reward)}</Text>
              </Pressable>
            ) : (
              <View style={styles.questReward}>
                <Coin size={18} />
                <Text style={styles.questRewardText}>+{q.reward}</Text>
              </View>
            )}
          </View>
        );
      })}
      <View style={styles.questBonus}>
        <Chest type="lesson" size={40} />
        <Text style={[styles.small, { flex: 1 }]}>
          {quests.all_bonus_claimed || bonus
            ? tr('Все задания выполнены — сундук и заморозка серии уже у тебя! Новые задания завтра.')
            : tr('Выполни все 3 задания — получишь сундук, заморозку серии и ещё +40 очков в лигу. Готово: {0} из 3.', doneCount)}
        </Text>
      </View>
      {!!error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}
const MIN = 50; // очков, чтобы участвовать

function daysLeft(endsAt) {
  const ms = new Date(endsAt) - Date.now();
  return Math.max(0, Math.ceil(ms / 86400000));
}

export default function LeagueScreen({ league, onReload, onClaim, onOpenFriends, onBack, quests, onReloadQuests, onClaimQuest, onLoadProfile }) {
  const [busy, setBusy] = useState(false);
  const [profileOf, setProfileOf] = useState(null); // открытый профиль друга (id)
  const [error, setError] = useState('');
  const [reveal, setReveal] = useState(null);
  useEffect(() => { onReload?.(); onReloadQuests?.(); }, []);

  if (!league) {
    return (
      <View style={[styles.wrap, { flex: 1, justifyContent: 'center' }]}>
        <Text style={styles.small}>{tr('Загрузка…')}</Text>
      </View>
    );
  }

  if (!league.enabled) {
    return (
      <ScrollView contentContainerStyle={styles.wrap}>
        {onBack && <Pressable accessibilityRole="button" onPress={onBack} style={styles.back}><Text style={styles.backText}>‹ {tr('Назад')}</Text></Pressable>}
        <View style={coinRow}>
          <Text style={[styles.h1, { flex: 1 }]}>🏆 {tr('Лига друзей')}</Text>
          <CoinBalance />
        </View>
        <Text style={styles.small}>{tr('Друзья выключены в разделе «Для взрослых». Попроси родителей включить их.')}</Text>
      </ScrollView>
    );
  }

  const table = league.table || [];
  let place = 0;
  let prev = null;
  const rows = table.map((r, i) => {
    const playing = r.score >= MIN;
    if (playing && r.score !== prev) place = i + 1;
    prev = r.score;
    return { ...r, place: playing ? place : null };
  });
  const left = daysLeft(league.ends_at);
  const last = league.last_week || {};

  async function claim() {
    setBusy(true);
    setError('');
    try {
      const res = await onClaim();
      setReveal({
        id: `league-${Date.now()}`, kind: 'pack', chests: 1, chestType: res.chest,
        headline: res.place === 1 ? tr('1-Е МЕСТО В ЛИГЕ!') : tr('{0}-Е МЕСТО В ЛИГЕ!', res.place),
      });
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      {reveal && <RewardReveal item={reveal} intro="box" onClose={() => setReveal(null)} />}
      {!!profileOf && !!onLoadProfile && <FriendProfile otherId={profileOf} load={onLoadProfile} onClose={() => setProfileOf(null)} />}
      {onBack && <Pressable accessibilityRole="button" onPress={onBack} style={styles.back}><Text style={styles.backText}>‹ {tr('Назад')}</Text></Pressable>}
      <View style={coinRow}>
        <Text style={[styles.h1, { flex: 1 }]}>🏆 {tr('Лига друзей')}</Text>
        <CoinBalance />
      </View>
      <Text style={styles.small}>
        {tr('Кто за неделю даст больше верных ответов. До конца недели: {0} {1}.', left, plural(left, tr('день'), tr('дня'), tr('дней')))}
      </Text>

      {last.reward && (
        <View style={styles.prize}>
          <Text style={styles.prizeIcon}>{MEDAL[(last.place || 1) - 1] || '🏅'}</Text>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.prizeTitle}>{tr('Прошлая неделя: {0}-е место!', last.place)}</Text>
            <Text style={styles.small}>{last.reward === 'skin' ? tr('Награда — сундук со скинами') : tr('Награда — сундук за урок')}</Text>
          </View>
          <Pressable accessibilityRole="button" disabled={busy} onPress={claim} style={styles.claim}>
            <Text style={styles.claimText}>{busy ? '…' : tr('Забрать')}</Text>
          </Pressable>
        </View>
      )}
      {!!error && <Text style={styles.error}>{error}</Text>}

      <View style={styles.table}>
        {rows.map((r, i) => (
          <Pressable
            key={r.id}
            accessibilityRole="button"
            accessibilityLabel={tr('Профиль: {0}', r.nickname || tr('Без имени'))}
            disabled={!onLoadProfile}
            onPress={() => setProfileOf(r.id)}
            style={({ pressed }) => [styles.row, r.me && styles.rowMe, i < rows.length - 1 && styles.rowBorder, pressed && { opacity: 0.7 }]}
          >
            <Text style={styles.place}>{r.place ? (MEDAL[r.place - 1] || r.place) : '·'}</Text>
            <UserAvatar value={r.avatar} size={40} kamiColor={r.kami_color} hat={r.hat_value || null} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.name, r.me && { color: colors.greenDark }]} numberOfLines={1}>
                {r.nickname || tr('Без имени')}{r.me ? ` · ${tr('ты')}` : ''}
              </Text>
              {!!r.level && <Text style={styles.tiny}>🎓 {tr('Уровень {0}', r.level)}</Text>}
              {!r.place && <Text style={styles.tiny}>{tr('Ещё {0} до участия', MIN - r.score)}</Text>}
            </View>
            <Text style={styles.score}>{r.score}</Text>
            {!!onLoadProfile && <Text style={styles.chev}>›</Text>}
          </Pressable>
        ))}
      </View>

      {table.length <= 1 && (
        <View style={{ gap: 10 }}>
          <Text style={styles.small}>{tr('Пока в лиге только ты. Добавь друзей по коду — и соревнуйтесь каждую неделю!')}</Text>
          {onOpenFriends && <Button title={tr('Добавить друзей')} onPress={onOpenFriends} />}
        </View>
      )}

      <Text style={styles.rules}>
        {tr('Очки дают за уроки, задания дня и новые уровни. Чем больше занимаешься — тем выше в лиге. Награды за неделю: 🥇 — сундук со скинами, 🥈 и 🥉 — сундук за урок.')}
      </Text>
    </ScrollView>
  );
}

let styles;
registerStyles(() => {
  styles = StyleSheet.create({
  wrap: { padding: 20, gap: 14 },
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  backText: { fontSize: 16, fontWeight: '700', color: colors.green },
  h1: { fontSize: 26, fontWeight: '900', color: colors.text },
  small: { fontSize: 14, color: colors.muted, lineHeight: 20 },
  tiny: { fontSize: 12, color: colors.muted },
  chev: { fontSize: 22, color: colors.muted, marginLeft: 2 },
  error: { fontSize: 14, color: colors.danger },
  prize: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg, borderWidth: 2, borderColor: line('#F5C443'), backgroundColor: surf('#FFFBEB') },
  prizeIcon: { fontSize: 34 },
  prizeTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  claim: { minHeight: 42, paddingHorizontal: 14, borderRadius: radius.sm, backgroundColor: '#F79009', alignItems: 'center', justifyContent: 'center' },
  claimText: { fontSize: 14, fontWeight: '900', color: '#FFFFFF' },
  table: { backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12 },
  rowMe: { backgroundColor: colors.greenLight },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.track },
  place: { width: 30, fontSize: 20, fontWeight: '900', color: colors.muted, textAlign: 'center' },
  name: { fontSize: 16, fontWeight: '700', color: colors.text },
  score: { fontSize: 18, fontWeight: '900', color: colors.text },
  rules: { fontSize: 12, color: colors.muted, lineHeight: 17 },
  quests: { gap: 10, marginTop: 8 },
  questsHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  h2: { fontSize: 20, fontWeight: '800', color: colors.text },
  quest: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: radius.lg || 16, borderWidth: 1, borderColor: colors.border, padding: 14 },
  questReady: { borderColor: colors.green, borderWidth: 2 },
  questLeague: { fontSize: 12, fontWeight: '700', color: colors.muted },
  questTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  questBarRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  questCount: { fontSize: 12, fontWeight: '700', color: colors.muted, minWidth: 40, textAlign: 'right' },
  questDone: { fontSize: 13, fontWeight: '800', color: colors.greenDark },
  questClaim: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.green, borderRadius: 999, paddingHorizontal: 14, minHeight: 44 },
  questClaimText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  questReward: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  questRewardText: { fontSize: 14, fontWeight: '800', color: colors.text },
  questBonus: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: colors.track },
});
});
