// «Итоги года» (как в Duolingo): яркие карточки одна за другой — листаются свайпом или стрелками.
// Открываются с 1 декабря по 31 января сколько угодно раз. Цифры — за год по 30 ноября
// (об этом написано на первой карточке).
import { registerStyles } from '../theme';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Kami from '../components/Kami';
import { tr } from '../i18n';
import haptic from '../lib/haptics';

const WEEKDAYS_ON = ['', 'по понедельникам', 'по вторникам', 'по средам', 'по четвергам', 'по пятницам', 'по субботам', 'по воскресеньям'];

// Число «набегает» от нуля, когда карточка на экране.
function CountUp({ to, active, style, suffix = '' }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!active) return undefined;
    let cur = 0;
    setN(0);
    const step = Math.max(1, Math.round(to / 30));
    const t = setInterval(() => {
      cur = Math.min(to, cur + step);
      setN(cur);
      if (cur >= to) clearInterval(t);
    }, 28);
    return () => clearInterval(t);
  }, [active, to]);
  return <Text style={style} accessibilityLabel={`${to}${suffix}`}>{n.toLocaleString('ru-RU')}{suffix}</Text>;
}

// Ками на карточке подпрыгивает и покачивается.
function JumpingKami({ kamiColor, active, mood = 'excited' }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!active) return undefined;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 420, easing: Easing.out(Easing.quad), useNativeDriver: false }),
      Animated.timing(v, { toValue: 0, duration: 420, easing: Easing.in(Easing.quad), useNativeDriver: false }),
      Animated.delay(500),
    ]));
    loop.start();
    return () => loop.stop();
  }, [active]);
  return (
    <Animated.View style={{ transform: [
      { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -22] }) },
      { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['-4deg', '5deg'] }) },
    ] }}>
      <Kami size={170} color={kamiColor} mood={mood} />
    </Animated.View>
  );
}

// Любимый предмет — по выученным за год словам.
function favoriteSubject(wordIds, topics) {
  const bySubject = {};
  const ids = new Set(wordIds);
  for (const t of topics) {
    for (const w of t.words) if (ids.has(w.id)) bySubject[t.subject] = (bySubject[t.subject] || 0) + 1;
  }
  const best = Object.entries(bySubject).sort((a, b) => b[1] - a[1])[0];
  return best ? best[0] : null;
}

export function buildSlides(r, topics) {
  if (!r) return [];
  const slides = [{ key: 'intro', bg: '#1F7A52', kicker: tr('ИТОГИ ГОДА'), title: tr('Твой {0} год с Ками', r.year), text: tr('Давай посмотрим, чего ты добился!'), note: tr('Статистика на 1 декабря {0} года', r.year) }];
  if (!r.lessons && !r.answers) {
    slides.push({ key: 'empty', bg: '#3D7BF2', title: tr('Всё только начинается!'), text: tr('В этом году ты только познакомился с Ками. Занимайся — и в следующих итогах будет чем гордиться.') });
  } else {
    slides.push({ key: 'lessons', bg: '#3D7BF2', kicker: tr('УРОКИ'), value: r.lessons, title: tr('уроков пройдено'), text: tr('Каждый урок — шаг к тому, чтобы понимать учителя с первого слова.') });
    slides.push({ key: 'minutes', bg: '#F28C38', kicker: tr('ВРЕМЯ'), value: r.minutes, prefix: '≈', title: tr('минут с Ками'), text: tr('Ты сидел в телефоне не зря!'), note: tr('Время мы считаем примерно — по урокам и ответам.') });
    slides.push({ key: 'days', bg: '#9B6BFF', kicker: tr('ДНИ'), value: r.days, title: tr('дней с занятиями'), text: r.top_weekday ? tr('Чаще всего ты занимался {0}.', tr(WEEKDAYS_ON[r.top_weekday])) : '' });
    slides.push({ key: 'streak', bg: '#E9534A', kicker: tr('СЕРИЯ'), value: r.best_streak, icon: '🔥', title: tr('дней подряд — твоя лучшая серия'), text: tr('Выходные серию не рвут, как и в приложении.') });
    if (r.accuracy != null) slides.push({ key: 'accuracy', bg: '#2E9E6B', kicker: tr('ТОЧНОСТЬ'), value: r.accuracy, suffix: '%', title: tr('верных ответов'), text: tr('Всего верных ответов за год: {0}.', r.answers) });
    const fav = favoriteSubject(r.word_ids || [], topics);
    slides.push({ key: 'words', bg: '#0FA3B1', kicker: tr('СЛОВА'), value: r.learned, title: tr('новых испанских слов'), text: fav ? tr('Больше всего слов — по предмету {0}.', fav) : tr('Каждое из них ты теперь узнаешь на уроке.') });
    if (r.better_than != null && r.better_than >= 30) slides.push({ key: 'better', bg: '#FFC83D', dark: true, kicker: tr('СРЕДИ УЧЕНИКОВ'), value: r.better_than, suffix: '%', title: tr('учеников Ками ответили за год меньше тебя'), text: tr('Ты в числе самых старательных!') });
  }
  slides.push({ key: 'outro', bg: '#1F7A52', title: `¡Hasta ${r.year + 1}!`, text: tr('Спасибо, что учился с Ками. В новом году будет ещё интереснее!'), last: true });
  return slides;
}

export default function YearReviewScreen({ review, topics, kamiColor, onClose }) {
  const { width } = useWindowDimensions();
  const slides = buildSlides(review, topics);
  const [page, setPage] = useState(0);
  const scroller = useRef(null);
  const go = (i) => {
    const to = Math.max(0, Math.min(slides.length - 1, i));
    scroller.current?.scrollTo({ x: to * width, animated: true });
    setPage(to);
    haptic.tap();
  };
  const s = slides[page] || {};
  const fg = s.dark ? '#1B1F1D' : '#FFFFFF';
  return (
    <Modal animationType="slide" visible onRequestClose={onClose}>
      <View style={[styles.full, { backgroundColor: s.bg || '#1F7A52' }]}>
        <SafeAreaView style={{ flex: 1 }}>
          {/* Полоски сверху — сколько карточек и где ты сейчас. */}
          <View style={styles.dashes}>
            {slides.map((sl, i) => (
              <View key={sl.key} style={[styles.dash, { backgroundColor: s.dark ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.35)' }, i <= page && { backgroundColor: fg }]} />
            ))}
          </View>
          <View style={styles.topRow}>
            <Text style={[styles.counter, { color: fg }]}>{page + 1} / {slides.length}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={tr('Закрыть итоги года')} hitSlop={12} style={styles.close}>
              <Text style={[styles.closeText, { color: fg }]}>✕</Text>
            </Pressable>
          </View>

          <ScrollView
            ref={scroller}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
            style={{ flex: 1 }}
          >
            {slides.map((sl, i) => {
              const c = sl.dark ? '#1B1F1D' : '#FFFFFF';
              return (
                <View key={sl.key} style={[styles.slide, { width }]} accessible accessibilityLabel={[sl.kicker, sl.value != null ? `${sl.prefix || ''}${sl.value}${sl.suffix || ''}` : '', sl.title, sl.text, sl.note].filter(Boolean).join('. ')}>
                  <JumpingKami kamiColor={kamiColor} active={i === page} mood={sl.key === 'empty' ? 'happy' : 'excited'} />
                  {!!sl.kicker && <Text style={[styles.kicker, { color: c }]}>{sl.kicker}</Text>}
                  {sl.value != null && (
                    <View style={styles.valueRow}>
                      {!!sl.icon && <Text style={styles.icon}>{sl.icon}</Text>}
                      {!!sl.prefix && <Text style={[styles.value, { color: c }]}>{sl.prefix}</Text>}
                      <CountUp to={sl.value} active={i === page} suffix={sl.suffix || ''} style={[styles.value, { color: c }]} />
                    </View>
                  )}
                  <Text style={[sl.value != null ? styles.title : styles.bigTitle, { color: c }]}>{sl.title}</Text>
                  {!!sl.text && <Text style={[styles.text, { color: c }]}>{sl.text}</Text>}
                  {!!sl.note && <Text style={[styles.note, { color: c }]}>{sl.note}</Text>}
                </View>
              );
            })}
          </ScrollView>

          <View style={styles.nav}>
            <Pressable
              onPress={() => go(page - 1)}
              disabled={page === 0}
              accessibilityRole="button"
              accessibilityLabel={tr('Назад')}
              style={[styles.arrow, { borderColor: fg, opacity: page === 0 ? 0.3 : 1 }]}
            >
              <Text style={[styles.arrowText, { color: fg }]}>‹</Text>
            </Pressable>
            {s.last ? (
              <Pressable onPress={onClose} accessibilityRole="button" style={[styles.done, { backgroundColor: fg }]}>
                <Text style={[styles.doneText, { color: s.bg }]}>{tr('Готово')}</Text>
              </Pressable>
            ) : (
              <Pressable onPress={() => go(page + 1)} accessibilityRole="button" accessibilityLabel={tr('Дальше')} style={[styles.done, { backgroundColor: fg }]}>
                <Text style={[styles.doneText, { color: s.bg }]}>{tr('Дальше ›')}</Text>
              </Pressable>
            )}
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

let styles;
registerStyles(() => {
  styles = StyleSheet.create({
  full: { flex: 1 },
  dashes: { flexDirection: 'row', gap: 4, paddingHorizontal: 16, paddingTop: 8 },
  dash: { flex: 1, height: 4, borderRadius: 2 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 6 },
  counter: { fontSize: 13, fontWeight: '800', opacity: 0.85 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 24, fontWeight: '800' },
  slide: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, gap: 10 },
  kicker: { fontSize: 15, fontWeight: '900', letterSpacing: 2, opacity: 0.9, marginTop: 12 },
  valueRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  icon: { fontSize: 48 },
  value: { fontSize: 76, fontWeight: '900' },
  title: { fontSize: 22, fontWeight: '800', textAlign: 'center' },
  bigTitle: { fontSize: 34, fontWeight: '900', textAlign: 'center', marginTop: 12 },
  text: { fontSize: 17, lineHeight: 24, fontWeight: '600', textAlign: 'center', opacity: 0.95 },
  note: { fontSize: 12, textAlign: 'center', opacity: 0.8, marginTop: 6 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingBottom: 16, paddingTop: 8 },
  arrow: { width: 56, height: 56, borderRadius: 28, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  arrowText: { fontSize: 32, fontWeight: '800', marginTop: -4 },
  done: { flex: 1, minHeight: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  doneText: { fontSize: 18, fontWeight: '900' },
});
});
