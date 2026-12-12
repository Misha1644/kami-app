// Путь по дням на главной (как в Duolingo): у каждого учебного дня — своя поляна с тропинкой,
// кружки на ней — уроки этого дня по расписанию. Следующий день открывается,
// когда пройдены все уроки предыдущих. Нажатие на кружок — карточка «Начать урок» / «Сменить тему».
import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Animated, Easing, Modal, useWindowDimensions } from 'react-native';
import MapScenery, { hashKey } from './MapScenery';
import Kami from './Kami';
import { Button, ProgressBar } from './ui';
import { colors, registerStyles } from '../theme';
import { learnedCount, subjectByCode } from '../data/content';
import { tr } from '../i18n';

const ZIGZAG = [0, 0.22, 0.32, 0.22, 0, -0.22, -0.32, -0.22];

// days: [{ date, label, dateText, codes }] — коды предметов дня, у которых есть темы.
export default function DayPath({ days, doneMap, currentFor, learned, savedLessons, scenery, kamiColor, onStart, onOpenTopics }) {
  const [picked, setPicked] = useState(null); // { day, code, locked, prevLabel }

  // Статус каждого дня: открыт, если все уроки предыдущих дней пройдены.
  let open = true;
  let prevLabel = null;
  let currentKey = null; // первый непройденный урок в открытом дне — там стоит Ками
  const rows = days.map((day) => {
    const done = doneMap[day.date] || [];
    const unlocked = open;
    const lessons = day.codes.map((code) => {
      const isDone = done.includes(code);
      if (unlocked && !isDone && !currentKey) currentKey = `${day.date}:${code}`;
      return { code, done: isDone };
    });
    const allDone = lessons.every((l) => l.done);
    const row = { ...day, lessons, unlocked, allDone, prevLabel };
    if (!allDone) open = false;
    prevLabel = day.onLabel;
    return row;
  });

  return (
    <View style={{ gap: 14 }}>
      {rows.map((row, di) => (
        <View key={row.date} style={{ gap: 8 }}>
          <View style={[styles.banner, row.allDone ? styles.bannerDone : row.unlocked ? styles.bannerOpen : styles.bannerLocked]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.bannerTitle, !row.unlocked && { color: colors.muted }]}>
                {row.allDone ? '✓ ' : row.unlocked ? '' : '🔒 '}{row.label} · {row.dateText}
              </Text>
              <Text style={[styles.bannerSub, !row.unlocked && { color: colors.muted }]}>
                {row.unlocked
                  ? tr('Пройдено уроков: {0} из {1}', row.lessons.filter((l) => l.done).length, row.lessons.length)
                  : tr('Откроется, когда пройдёшь уроки на {0}', row.prevLabel)}
              </Text>
            </View>
          </View>
          <DayIsland
            seed={hashKey(row.date)}
            scenery={scenery}
            row={row}
            currentKey={currentKey}
            currentFor={currentFor}
            learned={learned}
            kamiColor={kamiColor}
            onPick={(code, done) => setPicked({ row, code, done })}
            index={di}
          />
        </View>
      ))}

      {!!picked && (() => {
        const { row, code, done } = picked;
        const subj = subjectByCode(code);
        const t = currentFor(code);
        const n = t ? learnedCount(t, learned) : 0;
        const close = () => setPicked(null);
        return (
          <Modal transparent animationType="fade" visible onRequestClose={close}>
            <Pressable style={styles.sheetBg} onPress={close} accessibilityLabel={tr('Закрыть')}>
              <Pressable style={styles.sheet} onPress={() => {}}>
                <View style={{ gap: 2 }}>
                  <Text style={styles.small}>{row.label} · {row.dateText}{done ? ' · ' + tr('пройдено') : ''}</Text>
                  <Text style={styles.h1}>{subj.es}</Text>
                  {!!t && <Text style={styles.small}>{t.title}{t.titleRu ? ` · ${t.titleRu}` : ''}</Text>}
                </View>
                {!!t && <ProgressBar value={n / t.words.length} />}
                {!row.unlocked ? (
                  <Text style={styles.lockText}>🔒 {tr('Сначала пройди уроки на {0} — тогда откроется и этот день.', row.prevLabel)}</Text>
                ) : (
                  !!t && (
                    <Button
                      title={savedLessons?.[t.id] ? tr('Продолжить урок') : done ? tr('Пройти ещё раз') : tr('Начать урок')}
                      onPress={() => { close(); onStart(t.id); }}
                    />
                  )
                )}
                {!!onOpenTopics && (
                  <Button title={tr('Сменить тему ›')} variant="secondary" onPress={() => { close(); onOpenTopics(code); }} />
                )}
                <Pressable onPress={close} accessibilityRole="button" style={styles.close}>
                  <Text style={styles.closeText}>{tr('Закрыть')}</Text>
                </Pressable>
              </Pressable>
            </Pressable>
          </Modal>
        );
      })()}
    </View>
  );
}

function DayIsland({ seed, scenery, row, currentKey, currentFor, learned, kamiColor, onPick, index }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [points, setPoints] = useState({});
  const report = useCallback((i, point) => setPoints((prev) => {
    const old = prev[i];
    if (old && Math.abs(old.x - point.x) < 1 && Math.abs(old.y - point.y) < 1) return prev;
    return { ...prev, [i]: point };
  }), []);
  const ordered = Object.keys(points).map(Number).sort((a, b) => a - b).map((k) => points[k]);
  return (
    <View
      style={[styles.island, !row.unlocked && { opacity: 0.7 }]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((o) => (Math.abs(o.width - width) < 1 && Math.abs(o.height - height) < 1 ? o : { width, height }));
      }}
    >
      <MapScenery width={size.width} height={size.height} points={ordered} kind={scenery} dark={false} seed={seed} />
      {row.lessons.map((l, i) => (
        <Node
          key={l.code}
          index={i}
          code={l.code}
          topic={currentFor(l.code)}
          learned={learned}
          done={l.done}
          locked={!row.unlocked}
          isCurrent={currentKey === `${row.date}:${l.code}`}
          offset={ZIGZAG[(i + index * 3) % ZIGZAG.length]}
          last={i === row.lessons.length - 1}
          report={report}
          kamiColor={kamiColor}
          onPress={() => onPick(l.code, l.done)}
        />
      ))}
    </View>
  );
}

function Node({ index, code, topic, done, locked, isCurrent, offset, last, report, kamiColor, onPress }) {
  const { width } = useWindowDimensions();
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!isCurrent) return undefined;
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: false }));
    loop.start();
    return () => loop.stop();
  }, [isCurrent]);
  const subj = subjectByCode(code);
  const size = isCurrent ? 76 : 64;
  const fill = locked ? '#D5DAD6' : done ? colors.greenBar : isCurrent ? colors.green : '#FFFFFF';
  const icon = locked ? '🔒' : done ? '✓' : isCurrent ? '▶' : '★';
  const iconColor = done || isCurrent ? '#FFFFFF' : colors.green;
  const shift = offset * Math.min(width, 520) * 0.6;
  const state = locked ? tr('закрыто') : done ? tr('пройдено') : tr('можно начать');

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
        accessibilityLabel={`${subj.es}${topic ? '. ' + topic.title : ''}. ${state}`}
        onPress={onPress}
        style={({ pressed }) => ({ alignItems: 'center', width: 150, transform: [{ scale: pressed ? 0.94 : 1 }] })}
      >
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
          {isCurrent && (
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
              borderWidth: !locked && !done && !isCurrent ? 3 : 0, borderColor: colors.green,
              alignItems: 'center', justifyContent: 'center',
              borderBottomWidth: 5, borderBottomColor: 'rgba(0,0,0,0.18)',
            }}
          >
            <Text style={{ fontSize: isCurrent ? 30 : 24, fontWeight: '900', color: iconColor }}>{icon}</Text>
          </View>
          {isCurrent && (
            <View pointerEvents="none" style={[styles.kami, offset > 0.05 ? { right: size - 6 } : { left: size - 6 }]}>
              <Kami size={44} color={kamiColor} />
            </View>
          )}
        </View>
        <View style={styles.label}>
          <Text style={[styles.labelTitle, isCurrent && { fontWeight: '900' }]} numberOfLines={1}>{subj.es}</Text>
          {!!topic && <Text style={styles.labelSub} numberOfLines={1}>{topic.title}</Text>}
        </View>
      </Pressable>
      {!last && <View style={{ height: 26 }} />}
    </View>
  );
}

let styles;
registerStyles(() => {
  styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 4 },
  bannerOpen: { backgroundColor: colors.green, borderBottomColor: colors.greenDark },
  bannerDone: { backgroundColor: colors.greenBar, borderBottomColor: colors.green },
  bannerLocked: { backgroundColor: colors.track, borderBottomColor: colors.border },
  bannerTitle: { fontSize: 17, fontWeight: '900', color: '#FFFFFF' },
  bannerSub: { fontSize: 13, fontWeight: '600', color: '#E6F4EC' },
  island: { borderRadius: 24, paddingVertical: 24, alignItems: 'center', overflow: 'hidden' },
  label: { marginTop: 6, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, backgroundColor: 'rgba(246,247,244,0.9)', alignItems: 'center', maxWidth: 150 },
  labelTitle: { fontSize: 13, fontWeight: '800', color: colors.text, textAlign: 'center' },
  labelSub: { fontSize: 11, color: colors.muted },
  kami: { position: 'absolute', bottom: -4 },
  sheetBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 32, gap: 12 },
  h1: { fontSize: 24, fontWeight: '800', color: colors.text },
  small: { fontSize: 13, color: colors.muted },
  lockText: { fontSize: 15, lineHeight: 21, color: colors.text },
  close: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' },
  closeText: { fontSize: 14, fontWeight: '700', color: colors.muted },
});
});
