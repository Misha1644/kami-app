// Все темы предмета: карта-тропинка (как в Tutto: мир на выбор в профиле, зимой поляна в снегу) или список.
// Нажатие на тему — карточка с «Учить» и «Проходим сейчас в классе».
import CoinBalance, { coinRow } from '../components/CoinBalance';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, View, Text, Pressable, StyleSheet, Animated, Easing, Modal, useWindowDimensions } from 'react-native';
import MapScenery, { hashKey } from '../components/MapScenery';
import Kami from '../components/Kami';
import Teacher from '../components/Teacher';
import { TEACHERS } from '../data/teachers';
import { speak } from '../lib/speech';
import { Button, Card, ProgressBar } from '../components/ui';
import { colors, radius, registerStyles } from '../theme';
import { learnedCount, subjectByCode } from '../data/content';
import { tr } from '../i18n';

export default function TopicsScreen({ subjectCode, topics, learned, currentId, onSetCurrent, onStudy, onBack, view = 'map', onSetView, scenery = 'meadow', kamiColor }) {
  const subj = subjectByCode(subjectCode);
  const [picked, setPicked] = useState(null); // тема, на которую нажали на карте
  // Следующая тема: та, что сейчас в классе (если не выучена), иначе первая невыученная.
  const nextId = (() => {
    const cur = topics.find((t) => t.id === currentId);
    if (cur && learnedCount(cur, learned) < cur.words.length) return cur.id;
    const first = topics.find((t) => learnedCount(t, learned) < t.words.length);
    return first ? first.id : null;
  })();
  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      <Pressable onPress={onBack} accessibilityRole="button" style={styles.back}>
        <Text style={styles.backText}>{tr('‹ Назад')}</Text>
      </Pressable>
      <View>
        <Text style={styles.small}>{tr('Темы предмета')}</Text>
        <View style={coinRow}>
          <Text style={[styles.h1, { flex: 1 }]}>{subj.es}</Text>
          <CoinBalance />
        </View>
        <Text style={styles.small}>{tr('Отметь тему, которую сейчас проходите в классе, — Ками покажет её на главной.')}</Text>
      </View>

      {!!TEACHERS[subjectCode] && (() => {
        const t = TEACHERS[subjectCode];
        return (
          <Card style={styles.teacherCard}>
            <View style={styles.teacherHead}>
              <Teacher teacher={t} size={72} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.small}>{tr('Учитель предмета')}</Text>
                <Text style={styles.title}>{t.name}</Text>
                <Text style={styles.small}>{tr(t.who)}</Text>
              </View>
            </View>
            <Text style={styles.about}>{tr(t.about)}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tr('Послушать: {0}', t.motto[0])}
              onPress={() => speak(t.motto[0], { lang: subjectCode === 'val' ? 'ca-ES' : 'es-ES' })}
              style={[styles.motto, { borderColor: t.color }]}
            >
              <Text style={styles.mottoEs}>🔊 «{t.motto[0]}»</Text>
              <Text style={styles.small}>{tr(t.motto[1])}</Text>
            </Pressable>
          </Card>
        );
      })()}

      {topics.length === 0 && <Text style={styles.small}>{tr('Для этого класса тем по предмету пока нет.')}</Text>}

      {topics.length > 0 && (
        <View style={styles.switch} accessibilityRole="tablist">
          {[['map', tr('Карта')], ['list', tr('Список')]].map(([v, label]) => (
            <Pressable
              key={v}
              accessibilityRole="tab"
              accessibilityState={{ selected: view === v }}
              onPress={() => onSetView && onSetView(v)}
              style={[styles.switchItem, view === v && styles.switchOn]}
            >
              <Text style={[styles.switchText, view === v && styles.switchTextOn]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {view === 'map' && topics.length > 0 && (
        <TopicMap
          seed={hashKey(subjectCode)}
          scenery={scenery}
          topics={topics}
          learned={learned}
          currentId={currentId}
          nextId={nextId}
          kamiColor={kamiColor}
          onPick={setPicked}
        />
      )}

      {view === 'list' && topics.map((t, i) => {
        const done = learnedCount(t, learned);
        const current = t.id === currentId;
        return (
          <Card key={t.id} style={[{ gap: 8 }, current && styles.current]}>
            <View style={styles.rowBetween}>
              <Text style={styles.num}>{i + 1}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{t.title}</Text>
                <Text style={styles.small}>{t.titleRu}</Text>
              </View>
              {current && <Text style={styles.badge}>{tr('сейчас в классе')}</Text>}
            </View>
            <ProgressBar value={done / t.words.length} />
            <View style={styles.rowBetween}>
              <Text style={styles.small}>{tr('{0} из {1} слов', done, t.words.length)}</Text>
              <View style={{ flexDirection: 'row', gap: 16 }}>
                {!current && (
                  <Text style={styles.linkMuted} onPress={() => onSetCurrent(t.id)} accessibilityRole="button">{tr('Проходим сейчас')}</Text>
                )}
                <Text style={styles.link} onPress={() => onStudy(t.id)} accessibilityRole="button">
                  {done === t.words.length ? tr('Повторить') : tr('Учить')}
                </Text>
              </View>
            </View>
          </Card>
        );
      })}

      {!!picked && (() => {
        const t = picked;
        const done = learnedCount(t, learned);
        const current = t.id === currentId;
        return (
          <Modal transparent animationType="fade" visible onRequestClose={() => setPicked(null)}>
            <Pressable style={styles.sheetBg} onPress={() => setPicked(null)} accessibilityLabel={tr('Закрыть')}>
              <Pressable style={styles.sheet} onPress={() => {}}>
                <View style={{ gap: 2 }}>
                  <Text style={styles.small}>{tr('Тема {0}', topics.indexOf(t) + 1)}{current ? ' · ' + tr('сейчас в классе') : ''}</Text>
                  <Text style={styles.h1}>{t.title}</Text>
                  <Text style={styles.small}>{t.titleRu}</Text>
                </View>
                <ProgressBar value={done / t.words.length} />
                <Text style={styles.small}>{tr('{0} из {1} слов', done, t.words.length)}</Text>
                <Button title={done === t.words.length ? tr('Повторить') : tr('Учить')} onPress={() => { setPicked(null); onStudy(t.id); }} />
                {!current && (
                  <Button title={tr('Проходим сейчас в классе')} variant="secondary" onPress={() => { onSetCurrent(t.id); setPicked(null); }} />
                )}
                <Pressable onPress={() => setPicked(null)} accessibilityRole="button" style={styles.close}>
                  <Text style={styles.linkMuted}>{tr('Закрыть')}</Text>
                </Pressable>
              </Pressable>
            </Pressable>
          </Modal>
        );
      })()}
    </ScrollView>
  );
}

// Змейка: сдвиг узлов влево-вправо (доля ширины).
const ZIGZAG = [0, 0.22, 0.32, 0.22, 0, -0.22, -0.32, -0.22];

// Поляна с тропинкой; узлы сообщают свои центры, чтобы провести через них тропинку.
function TopicMap({ seed, scenery, topics, learned, currentId, nextId, kamiColor, onPick }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [points, setPoints] = useState({});
  const report = useCallback((index, point) => setPoints((prev) => {
    const old = prev[index];
    if (old && Math.abs(old.x - point.x) < 1 && Math.abs(old.y - point.y) < 1) return prev;
    return { ...prev, [index]: point };
  }), []);
  const ordered = Object.keys(points).map(Number).sort((a, b) => a - b).map((k) => points[k]);
  return (
    <View
      style={styles.island}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((o) => (Math.abs(o.width - width) < 1 && Math.abs(o.height - height) < 1 ? o : { width, height }));
      }}
    >
      <MapScenery width={size.width} height={size.height} points={ordered} kind={scenery} dark={false} seed={seed} />
      {topics.map((t, i) => (
        <MapNode
          key={t.id}
          topic={t}
          index={i}
          done={learnedCount(t, learned)}
          isNext={t.id === nextId}
          isCurrent={t.id === currentId}
          offset={ZIGZAG[i % ZIGZAG.length]}
          last={i === topics.length - 1}
          report={report}
          kamiColor={kamiColor}
          onPress={() => onPick(t)}
        />
      ))}
    </View>
  );
}

function MapNode({ topic, index, done, isNext, isCurrent, offset, last, report, kamiColor, onPress }) {
  const { width } = useWindowDimensions();
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!isNext) return undefined;
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: false }));
    loop.start();
    return () => loop.stop();
  }, [isNext]);

  const total = topic.words.length;
  const status = done >= total ? 'done' : done > 0 ? 'started' : 'new';
  const size = isNext ? 76 : 64;
  const fill = status === 'done' ? colors.greenBar : isNext ? colors.green : status === 'started' ? colors.orange : '#FFFFFF';
  const icon = status === 'done' ? '✓' : isNext ? '▶' : status === 'started' ? `${done}/${total}` : String(index + 1);
  const iconColor = status === 'new' && !isNext ? colors.green : '#FFFFFF';
  const shift = offset * Math.min(width, 520) * 0.6;
  const caption = status === 'done' ? tr('Выучено') : tr('{0} из {1} слов', done, total);

  return (
    <View
      style={{ alignItems: 'center', transform: [{ translateX: shift }] }}
      onLayout={(e) => {
        const { x, y, width: w } = e.nativeEvent.layout;
        report(index, { x: x + w / 2 + shift, y: y + size / 2, offset });
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${topic.title}. ${topic.titleRu}. ${caption}${isCurrent ? '. ' + tr('сейчас в классе') : ''}`}
        onPress={onPress}
        style={({ pressed }) => ({ alignItems: 'center', width: 150, transform: [{ scale: pressed ? 0.94 : 1 }] })}
      >
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
          {isNext && (
            <Animated.View
              pointerEvents="none"
              style={{
                position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 3, borderColor: colors.green,
                opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }),
                transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] }) }],
              }}
            />
          )}
          <View
            style={{
              width: size, height: size, borderRadius: size / 2, backgroundColor: fill,
              borderWidth: status === 'new' && !isNext ? 3 : 0, borderColor: colors.green,
              alignItems: 'center', justifyContent: 'center',
              borderBottomWidth: 5, borderBottomColor: 'rgba(0,0,0,0.18)', // «таблетка», как у игровых кнопок
            }}
          >
            <Text style={{ fontSize: icon.length > 3 ? 15 : isNext ? 30 : 24, fontWeight: '900', color: iconColor }}>{icon}</Text>
          </View>
          {isCurrent && (
            <View pointerEvents="none" style={[styles.kami, offset > 0.05 ? { right: size - 6 } : { left: size - 6 }]}>
              <Kami size={44} color={kamiColor} />
            </View>
          )}
        </View>
        <View style={styles.label}>
          {isCurrent && <Text style={styles.badgeSmall}>{tr('сейчас в классе')}</Text>}
          <Text style={[styles.labelTitle, isNext && { fontWeight: '900' }]} numberOfLines={2}>{topic.title}</Text>
          <Text style={styles.labelSub} numberOfLines={1}>{caption}</Text>
        </View>
      </Pressable>
      {!last && <View style={{ height: 30 }} />}
    </View>
  );
}

let styles;
registerStyles(() => {
  styles = StyleSheet.create({
  wrap: { padding: 20, gap: 12 },
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  backText: { fontSize: 16, fontWeight: '700', color: colors.green },
  h1: { fontSize: 24, fontWeight: '800', color: colors.text },
  small: { fontSize: 13, color: colors.muted },
  teacherCard: { gap: 10 },
  teacherHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  about: { fontSize: 15, lineHeight: 21, color: colors.text },
  motto: { alignSelf: 'flex-start', borderLeftWidth: 4, paddingLeft: 10, paddingVertical: 4, minHeight: 44, justifyContent: 'center' },
  mottoEs: { fontSize: 15, fontWeight: '700', color: colors.text, fontStyle: 'italic' },
  current: { borderColor: colors.green, borderWidth: 2 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  num: { width: 24, fontSize: 15, fontWeight: '800', color: colors.muted, textAlign: 'center' },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  badge: { fontSize: 12, fontWeight: '700', color: colors.greenDark, backgroundColor: colors.greenLight, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.sm },
  link: { fontSize: 14, fontWeight: '700', color: colors.green, paddingVertical: 12 },
  linkMuted: { fontSize: 14, fontWeight: '700', color: colors.muted, paddingVertical: 12 },
  switch: { flexDirection: 'row', backgroundColor: colors.track, borderRadius: 999, padding: 4, alignSelf: 'flex-start' },
  switchItem: { minHeight: 40, paddingHorizontal: 18, borderRadius: 999, justifyContent: 'center' },
  switchOn: { backgroundColor: colors.card },
  switchText: { fontSize: 15, fontWeight: '700', color: colors.muted },
  switchTextOn: { color: colors.text },
  island: { borderRadius: 24, paddingVertical: 28, alignItems: 'center', overflow: 'hidden' },
  label: { marginTop: 6, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, backgroundColor: 'rgba(246,247,244,0.9)', alignItems: 'center', maxWidth: 150 },
  labelTitle: { fontSize: 13, fontWeight: '700', color: colors.text, textAlign: 'center' },
  labelSub: { fontSize: 11, color: colors.muted },
  badgeSmall: { fontSize: 10, fontWeight: '800', color: colors.greenDark, textTransform: 'uppercase' },
  kami: { position: 'absolute', bottom: -4 },
  sheetBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 32, gap: 12 },
  close: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' },
});
});
