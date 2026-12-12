// Экран после урока (как в Duolingo): Ками на весь экран рассказывает факт о твоих успехах.
// Каждый урок — другой факт (см. pickFact). «Лучше, чем N% учеников» — только когда учеников
// хватает для честного сравнения; иначе — личные цифры. Закрывается кнопкой «Продолжить».
import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Animated, Easing, Modal, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Kami from './Kami';
import { Button } from './ui';
import { colors, registerStyles, surf } from '../theme';
import { tr } from '../i18n';
import haptic from '../lib/haptics';

export const LESSON_FACTS = {
  others_today: { title: 'Ты в числе лучших!', text: 'Сегодня ты дал больше верных ответов, чем {0}% учеников Ками!', label: 'учеников позади', color: '#F5A623' },
  others_learned: { title: 'Настоящий знаток!', text: 'Ты выучил больше слов, чем {0}% учеников Ками!', label: 'учеников позади', color: '#9B6BFF' },
  self: { title: 'Твой лучший день!', text: 'Сегодня ты ответил верно больше, чем в {0}% своих прошлых дней!', label: 'твоих дней позади', color: '#E9534A' },
  today_answers: { title: 'Сегодня ты в ударе!', text: 'Верных ответов сегодня: {0}. Учитель точно заметит!', label: 'верных ответов', color: '#2E9E6B' },
  learned_total: { title: 'Твой словарь растёт!', text: 'Ты уже знаешь {0} испанских слов.', label: 'слов выучено', color: '#0FA3B1' },
  week_lessons: { title: 'Отличная неделя!', text: 'Уроков на этой неделе: {0}. Так держать!', label: 'уроков за неделю', color: '#3D7BF2' },
  week_days: { title: 'Ты занимаешься регулярно!', text: 'Дней с уроками на этой неделе: {0}.', label: 'дней на неделе', color: '#9B6BFF' },
  total_lessons: { title: 'Ещё один урок позади!', text: 'Всего пройдено уроков: {0}.', label: 'уроков всего', color: '#3D7BF2' },
  streak: { title: 'Серия растёт!', text: 'Ты занимаешься {0} дней подряд.', label: 'дней подряд 🔥', color: '#E9534A' },
  lesson_result: { title: 'Урок пройден!', text: 'Точность в этом уроке: {0}%.', label: 'точность урока', color: '#2E9E6B' },
  accuracy_today: { title: 'Меткие ответы!', text: '{0}% ответов сегодня — верные.', label: 'верных ответов', color: '#2E9E6B' },
};

// Выбираем факт, которого не было в последних трёх уроках; сравнения с другими — чаще.
export async function pickFact(facts) {
  const list = (facts || []).filter((f) => LESSON_FACTS[f.kind]);
  if (!list.length) return null;
  let recent = [];
  try { recent = JSON.parse((await AsyncStorage.getItem('kami.fact.recent')) || '[]'); } catch (e) { recent = []; }
  const fresh = list.filter((f) => !recent.includes(f.kind));
  const pool = fresh.length ? fresh : list;
  const others = pool.filter((f) => f.kind.startsWith('others'));
  const pick = others.length && Math.random() < 0.6 ? others[0] : pool[Math.floor(Math.random() * pool.length)];
  try { await AsyncStorage.setItem('kami.fact.recent', JSON.stringify([pick.kind, ...recent].slice(0, 3))); } catch (e) { /* не страшно */ }
  return pick;
}

// Похвала или поддержка — по точности этого урока.
const PERFECT = [
  'Ни одной ошибки! Я в восторге!',
  'Идеально! Я тобой восхищаюсь!',
  '100% — это просто блестяще!',
  'Без единой ошибки — ты настоящий чемпион!',
];
function cheerFor(acc) {
  if (acc == null) return null;
  if (acc >= 100) return { text: PERFECT[Math.floor(Math.random() * PERFECT.length)], color: '#2E9E6B' };
  if (acc >= 90) return { text: 'Почти без ошибок — ты супер!', color: '#2E9E6B' };
  if (acc >= 70) return { text: 'Хорошая работа! Ещё чуть-чуть — и будет идеально.', color: '#3D7BF2' };
  return { text: 'Ошибки — это нормально. Повторим трудные слова — и всё получится!', color: '#E07A1F' };
}

export default function CompareCard({ data, kamiColor, accuracy, onClose }) {
  // Похвалу выбираем один раз: экран перерисовывается, пока бегут цифры.
  const cheerRef = useRef(undefined);
  if (cheerRef.current === undefined) cheerRef.current = cheerFor(accuracy);
  const cheer = cheerRef.current;
  const f = LESSON_FACTS[data.kind];
  const big = data.pct != null ? data.pct : data.value;
  const pop = useRef(new Animated.Value(0)).current;
  const jump = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    haptic.success();
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 60, useNativeDriver: false }).start();
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(jump, { toValue: 1, duration: 380, easing: Easing.out(Easing.quad), useNativeDriver: false }),
      Animated.timing(jump, { toValue: 0, duration: 380, easing: Easing.in(Easing.quad), useNativeDriver: false }),
      Animated.delay(700),
    ]));
    loop.start();
    let n = 0;
    const t = setInterval(() => {
      n = Math.min(big, n + Math.max(1, Math.round(big / 25)));
      setShown(n);
      if (n >= big) clearInterval(t);
    }, 30);
    return () => { loop.stop(); clearInterval(t); };
  }, []);
  if (!f) return null;
  return (
    <Modal animationType="fade" visible onRequestClose={onClose}>
      <SafeAreaView style={styles.full}>
        <View style={styles.center}>
          <Animated.View style={[styles.bubble, { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }]}>
            <Text style={styles.title}>{tr(f.title)}</Text>
            <Text style={styles.text}>{tr(f.text, data.pct != null ? data.pct : data.value)}</Text>
            <View style={styles.tail} />
          </Animated.View>
          <Animated.View style={{ transform: [{ translateY: jump.interpolate({ inputRange: [0, 1], outputRange: [0, -20] }) }] }}>
            <Kami size={190} color={kamiColor} mood="excited" />
          </Animated.View>
          <View style={[styles.stat, { borderColor: f.color }]} accessible accessibilityLabel={`${big}${data.pct != null ? '%' : ''} ${tr(f.label)}`}>
            <Text style={[styles.statHead, { backgroundColor: f.color }]}>{tr(f.label).toUpperCase()}</Text>
            <Text style={[styles.big, { color: f.color }]}>{shown}{data.pct != null ? '%' : ''}</Text>
          </View>
          {!!cheer && <Text style={[styles.cheer, { color: cheer.color }]}>{tr(cheer.text)}</Text>}
          {data.kind === 'self' && <Text style={styles.note}>{tr('Скоро здесь появится сравнение с другими учениками.')}</Text>}
        </View>
        <View style={styles.bottom}>
          <Button title={tr('Продолжить')} onPress={onClose} />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

let styles;
registerStyles(() => {
  styles = StyleSheet.create({
  full: { flex: 1, backgroundColor: colors.bg || '#F6F7F4' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, gap: 14 },
  bubble: { backgroundColor: surf('#FFFFFF'), borderRadius: 22, borderWidth: 2, borderColor: colors.border, paddingHorizontal: 20, paddingVertical: 16, gap: 6, maxWidth: 340 },
  tail: { position: 'absolute', bottom: -10, alignSelf: 'center', width: 18, height: 18, backgroundColor: surf('#FFFFFF'), borderRightWidth: 2, borderBottomWidth: 2, borderColor: colors.border, transform: [{ rotate: '45deg' }] },
  cheer: { fontSize: 17, fontWeight: '800', textAlign: 'center', maxWidth: 320 },
  title: { fontSize: 22, fontWeight: '900', color: colors.text, textAlign: 'center' },
  text: { fontSize: 17, lineHeight: 24, fontWeight: '600', color: colors.text, textAlign: 'center' },
  stat: { borderWidth: 2, borderRadius: 18, overflow: 'hidden', minWidth: 180, alignItems: 'center' },
  statHead: { alignSelf: 'stretch', textAlign: 'center', color: '#FFFFFF', fontSize: 12, fontWeight: '900', paddingVertical: 5, letterSpacing: 1 },
  big: { fontSize: 46, fontWeight: '900', paddingVertical: 6 },
  note: { fontSize: 12, color: colors.muted, textAlign: 'center' },
  bottom: { padding: 20, paddingBottom: 28 },
});
});
