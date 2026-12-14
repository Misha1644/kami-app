// Тест уровня при первом запуске (≈2 минуты): по 2 слова из 8 тем программы.
// Знает оба слова темы — тема считается знакомой: её слова отмечаем как известные (они придут в повторение),
// уроки начнутся с нового. Можно отказаться («Я только начинаю») или ответить «Не знаю».
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, View, Text, Pressable, StyleSheet } from 'react-native';
import Kami from '../components/Kami';
import { Button, ProgressBar } from '../components/ui';
import { colors, radius, registerStyles, surf } from '../theme';
import { tr } from '../i18n';
import { plural, getCourse } from '../data/content';
import haptic from '../lib/haptics';

const TOPICS = 8;
const PER_TOPIC = 2;

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Темы равномерно по программе (от первых к последним) и по 2 слова из каждой.
function buildTest(topics) {
  const pool = topics.filter((t) => !t.custom && !t.extra && t.words.filter((w) => w.es && w.ru).length >= PER_TOPIC);
  if (!pool.length) return [];
  const step = Math.max(1, pool.length / TOPICS);
  const chosen = [];
  for (let k = 0; k < TOPICS && Math.floor(k * step) < pool.length; k++) chosen.push(pool[Math.floor(k * step)]);
  const allMeanings = [...new Set(pool.flatMap((t) => t.words.map((w) => w.ru)).filter(Boolean))];
  const qs = [];
  for (const t of chosen) {
    for (const w of shuffle(t.words.filter((x) => x.es && x.ru)).slice(0, PER_TOPIC)) {
      const wrong = shuffle(allMeanings.filter((m) => m !== w.ru)).slice(0, 2);
      qs.push({ topic: t, word: w, options: shuffle([w.ru, ...wrong]) });
    }
  }
  return qs;
}

export default function PlacementScreen({ topics, kamiColor, onFinish, onSkip }) {
  const test = useMemo(() => buildTest(topics), [topics]);
  const [stage, setStage] = useState('intro'); // intro | quiz | result
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState(null);
  const [right, setRight] = useState({}); // topicId -> число верных
  const [busy, setBusy] = useState(false);

  const q = test[i];
  const knownTopics = useMemo(
    () => [...new Set(test.map((x) => x.topic))].filter((t) => (right[t.id] || 0) >= PER_TOPIC),
    [test, right],
  );

  function answer(opt) {
    if (picked !== null) return;
    const ok = opt === q.word.ru;
    setPicked(opt ?? '');
    if (ok) { haptic.success(); setRight((r) => ({ ...r, [q.topic.id]: (r[q.topic.id] || 0) + 1 })); } else haptic.tap();
    setTimeout(() => {
      setPicked(null);
      if (i + 1 < test.length) setI(i + 1); else setStage('result');
    }, ok ? 550 : 900);
  }

  async function finish() {
    setBusy(true);
    const words = knownTopics.flatMap((t) => t.words.map((w) => w.id));
    try { await onFinish(words); } finally { setBusy(false); }
  }

  useEffect(() => { if (!test.length) onSkip(); }, [test.length]); // нет тем — тест не нужен
  if (!test.length) return null;

  if (stage === 'intro') {
    return (
      <View style={styles.full}>
        <View style={styles.center}>
          <Kami size={170} color={kamiColor} mood="happy" />
          <Text style={styles.title}>{getCourse() === 'va' ? tr('Ты уже знаешь валенсийский?') : tr('Ты уже знаешь испанский?')}</Text>
          <Text style={styles.text}>{tr('Давай проверим за 2 минуты: {0} слов из разных тем. Что уже знаешь — пропустим, начнём с нового.', test.length)}</Text>
        </View>
        <View style={styles.bottom}>
          <Button title={tr('Проверить, что я знаю')} onPress={() => setStage('quiz')} />
          <Button title={tr('Я только начинаю')} variant="secondary" onPress={onSkip} />
        </View>
      </View>
    );
  }

  if (stage === 'result') {
    const n = knownTopics.length;
    const total = new Set(test.map((x) => x.topic.id)).size;
    return (
      <View style={styles.full}>
        <View style={styles.center}>
          <Kami size={170} color={kamiColor} mood={n ? 'excited' : 'happy'} />
          <Text style={styles.title}>{n ? tr('Здорово!') : tr('Отличное начало!')}</Text>
          <Text style={styles.text}>
            {n
              ? tr('Ты уже знаешь {0} {1} из {2}. Их слова будут в повторении, а уроки начнём с нового.', n, plural(n, tr('тему'), tr('темы'), tr('тем')), total)
              : tr('Начнём с самого начала — так будет легче. Через неделю ты удивишься, сколько уже знаешь!')}
          </Text>
          {n > 0 && (
            <View style={styles.list}>
              {knownTopics.map((t) => <Text key={t.id} style={styles.item} numberOfLines={1}>✓ {t.subject} · {t.titleRu || t.title}</Text>)}
            </View>
          )}
        </View>
        <View style={styles.bottom}>
          <Button title={busy ? tr('Минутку…') : tr('Продолжить')} disabled={busy} onPress={finish} />
        </View>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.quiz}>
      <View style={styles.top}>
        <View style={{ flex: 1 }}><ProgressBar value={i / test.length} /></View>
        <Pressable accessibilityRole="button" onPress={() => setStage('result')} hitSlop={8} style={styles.stop}>
          <Text style={styles.stopText}>{tr('Хватит')}</Text>
        </Pressable>
      </View>
      <Text style={styles.small}>{q.topic.subject}</Text>
      <Text style={styles.question}>{tr('Что значит это слово?')}</Text>
      <View style={styles.wordBox}><Text style={styles.word}>{q.word.es}</Text></View>
      {q.options.map((opt) => {
        const isRight = picked !== null && opt === q.word.ru;
        const isWrong = picked === opt && opt !== q.word.ru;
        return (
          <Pressable
            key={opt}
            accessibilityRole="button"
            disabled={picked !== null}
            onPress={() => answer(opt)}
            style={[styles.opt, isRight && styles.optRight, isWrong && styles.optWrong]}
          >
            <Text style={styles.optText}>{isRight ? '✓ ' : isWrong ? '✕ ' : ''}{opt}</Text>
          </Pressable>
        );
      })}
      <Pressable accessibilityRole="button" disabled={picked !== null} onPress={() => answer(null)} style={styles.dunno}>
        <Text style={styles.dunnoText}>{tr('Не знаю')}</Text>
      </Pressable>
    </ScrollView>
  );
}

let styles;
registerStyles(() => {
  styles = StyleSheet.create({
  full: { flex: 1, padding: 24, justifyContent: 'space-between' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  title: { fontSize: 26, fontWeight: '900', color: colors.text, textAlign: 'center' },
  text: { fontSize: 17, color: colors.muted, textAlign: 'center', maxWidth: 340 },
  list: { alignSelf: 'stretch', backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, gap: 6 },
  item: { fontSize: 15, fontWeight: '700', color: colors.greenDark },
  bottom: { gap: 10, paddingBottom: 8 },
  quiz: { padding: 20, gap: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stop: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  stopText: { fontSize: 15, fontWeight: '800', color: colors.muted },
  small: { fontSize: 14, color: colors.muted, marginTop: 8 },
  question: { fontSize: 18, fontWeight: '700', color: colors.text },
  wordBox: { backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.border, padding: 20, alignItems: 'center' },
  word: { fontSize: 28, fontWeight: '900', color: colors.text, textAlign: 'center' },
  opt: { minHeight: 56, justifyContent: 'center', backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.border, borderBottomWidth: 4, paddingHorizontal: 16 },
  optRight: { borderColor: colors.green, backgroundColor: surf('#E3F5EC') },
  optWrong: { borderColor: '#E5484D', backgroundColor: surf('#FDECEC') },
  optText: { fontSize: 17, fontWeight: '700', color: colors.text },
  dunno: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  dunnoText: { fontSize: 16, fontWeight: '800', color: colors.muted },
});
});
