// Ками подбадривает посреди урока (как в Duolingo): выпрыгивает снизу с облачком
// «¡Muy bien! Отличная работа!», немного машет и сам прячется. Нажатия не перехватывает.
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Kami from './Kami';
import { colors, ink, line, registerStyles, surf } from '../theme';
import { tr } from '../i18n';

export const KAMI_CHEERS = [
  ['¡Qué bien!', 'Здорово!'],
  ['¡Muy bien!', 'Отличная работа!'],
  ['¡Genial!', 'Так держать!'],
  ['¡Increíble!', 'Ты молодец!'],
  ['¡Perfecto!', 'Всё верно, продолжай!'],
  ['¡Sigue así!', 'У тебя отлично получается!'],
  ['¡Fantástico!', 'Учитель бы тобой гордился!'],
];

export default function KamiCheer({ cheer, kamiColor, raised }) {
  const v = useRef(new Animated.Value(0)).current;
  const wave = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.setValue(0);
    wave.setValue(0);
    Animated.sequence([
      Animated.spring(v, { toValue: 1, friction: 5, tension: 70, useNativeDriver: false }),
      Animated.sequence([0, 1, 2].map(() => Animated.sequence([
        Animated.timing(wave, { toValue: 1, duration: 140, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
        Animated.timing(wave, { toValue: 0, duration: 140, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
      ]))),
      Animated.delay(700),
      Animated.timing(v, { toValue: 0, duration: 250, useNativeDriver: false }),
    ]).start();
  }, [cheer?.key]);
  if (!cheer) return null;
  const [es, ru] = KAMI_CHEERS[cheer.i % KAMI_CHEERS.length];
  return (
    <View pointerEvents="none" style={[styles.wrap, raised && { bottom: 250 }]} accessibilityLiveRegion="polite">
      <Animated.View
        style={[styles.row, {
          opacity: v,
          transform: [
            { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [120, 0] }) },
            { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
          ],
        }]}
      >
        <Animated.View style={{ transform: [{ rotate: wave.interpolate({ inputRange: [0, 1], outputRange: ['-6deg', '8deg'] }) }] }}>
          <Kami size={96} color={kamiColor} mood="excited" />
        </Animated.View>
        <View style={styles.bubble}>
          <Text style={styles.es}>{es}</Text>
          <Text style={styles.ru}>{tr(ru)}</Text>
          <View style={styles.tail} />
        </View>
      </Animated.View>
    </View>
  );
}

let styles;
registerStyles(() => {
  styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, bottom: 110, alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  bubble: {
    backgroundColor: surf('#FFFFFF'), borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 40, maxWidth: 220,
    borderWidth: 2, borderColor: colors.greenBar,
    shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 4,
  },
  es: { fontSize: 18, fontWeight: '900', color: colors.greenDark },
  ru: { fontSize: 14, fontWeight: '700', color: colors.text },
  tail: { position: 'absolute', left: -9, bottom: 12, width: 16, height: 16, backgroundColor: surf('#FFFFFF'), borderLeftWidth: 2, borderBottomWidth: 2, borderColor: colors.greenBar, transform: [{ rotate: '45deg' }] },
});
});

// Похвала на весь экран (как в Duolingo): между заданиями, пока не нажмёшь «Продолжить» —
// есть время спокойно прочитать.
export function KamiCheerScreen({ cheer, kamiColor, onContinue, ContinueButton }) {
  const pop = useRef(new Animated.Value(0)).current;
  const wave = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 60, useNativeDriver: false }).start();
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(wave, { toValue: 1, duration: 300, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
      Animated.timing(wave, { toValue: 0, duration: 300, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
      Animated.delay(600),
    ]));
    loop.start();
    return () => loop.stop();
  }, [cheer?.key]);
  const [es, ru] = KAMI_CHEERS[cheer.i % KAMI_CHEERS.length];
  return (
    <View style={full.wrap}>
      <View style={full.center}>
        <Animated.View style={[full.bubble, { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]} accessibilityLiveRegion="polite">
          <Text style={full.es}>{es}</Text>
          <Text style={full.ru}>{tr(ru)}</Text>
          <View style={full.tail} />
        </Animated.View>
        <Animated.View style={{ transform: [
          { translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [200, 0] }) },
          { rotate: wave.interpolate({ inputRange: [0, 1], outputRange: ['-5deg', '7deg'] }) },
        ] }}>
          <Kami size={200} color={kamiColor} mood="excited" />
        </Animated.View>
      </View>
      <View style={full.bottom}>
        <ContinueButton title={tr('Продолжить')} onPress={onContinue} />
      </View>
    </View>
  );
}

let full;
registerStyles(() => {
  full = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg || '#F6F7F4' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18, paddingHorizontal: 24 },
  bubble: { backgroundColor: surf('#FFFFFF'), borderRadius: 24, borderWidth: 2, borderColor: colors.greenBar, paddingHorizontal: 22, paddingVertical: 18, alignItems: 'center', gap: 4, maxWidth: 330 },
  tail: { position: 'absolute', bottom: -11, alignSelf: 'center', width: 20, height: 20, backgroundColor: surf('#FFFFFF'), borderRightWidth: 2, borderBottomWidth: 2, borderColor: colors.greenBar, transform: [{ rotate: '45deg' }] },
  es: { fontSize: 30, fontWeight: '900', color: colors.greenDark, textAlign: 'center' },
  ru: { fontSize: 19, fontWeight: '700', color: colors.text, textAlign: 'center' },
  bottom: { padding: 20, paddingBottom: 28 },
});
});

// «Исправим ошибки?» — в конце урока, если были ошибки (как в Duolingo).
export function FixAskScreen({ count, kamiColor, Btn, onFix, onSkip }) {
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(pop, { toValue: 1, friction: 5, tension: 60, useNativeDriver: false }).start(); }, []);
  return (
    <View style={full.wrap}>
      <View style={full.center}>
        <Animated.View style={[full.bubble, { borderColor: colors.border, opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]} accessibilityLiveRegion="polite">
          <Text style={[full.es, { color: colors.text, fontSize: 26 }]}>{tr('Исправим ошибки?')}</Text>
          <Text style={full.ru}>{tr('Ошибок в уроке: {0}. Исправишь — и они засчитаются как верные ответы!', count)}</Text>
          <View style={[full.tail, { borderColor: colors.border }]} />
        </Animated.View>
        <Animated.View style={{ transform: [{ translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [200, 0] }) }] }}>
          <Kami size={200} color={kamiColor} />
        </Animated.View>
      </View>
      <View style={[full.bottom, { gap: 10 }]}>
        <Btn title={tr('Исправить ошибки')} onPress={onFix} />
        <Btn title={tr('Не сейчас')} variant="secondary" onPress={onSkip} />
      </View>
    </View>
  );
}

// «Новый уровень!» после статистики урока. За каждый уровень — +50 очков в лигу.
export function LevelUpScreen({ data, kamiColor, ContinueButton, onContinue }) {
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(pop, { toValue: 1, friction: 4, tension: 50, useNativeDriver: false }).start(); }, []);
  const gained = (data.new_levels || []).length || 1;
  return (
    <View style={[StyleSheet.absoluteFill, full.wrap, { zIndex: 50 }]}>
      <View style={full.center}>
        <Animated.View style={[lv.badge, { transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }] }]}>
          <Text style={lv.cap}>🎓</Text>
          <Text style={lv.num}>{data.level}</Text>
        </Animated.View>
        <Text style={lv.title}>{tr('Новый уровень!')}</Text>
        <Text style={full.ru}>{tr('Твой уровень знаний вырос до {0}.', data.level)}</Text>
        <Text style={lv.points}>🏆 {tr('+{0} очков в лигу', (data.points_per_level || 50) * gained)}</Text>
        <Kami size={130} color={kamiColor} mood="excited" />
      </View>
      <View style={full.bottom}>
        <ContinueButton title={tr('Продолжить')} onPress={onContinue} />
      </View>
    </View>
  );
}

let lv;
registerStyles(() => {
  lv = StyleSheet.create({
  badge: { width: 140, height: 140, borderRadius: 70, backgroundColor: '#3D7BF2', alignItems: 'center', justifyContent: 'center', borderWidth: 6, borderColor: line('#BFD3FB') },
  cap: { fontSize: 30, marginBottom: -6 },
  num: { fontSize: 56, fontWeight: '900', color: '#FFFFFF' },
  title: { fontSize: 28, fontWeight: '900', color: colors.text, textAlign: 'center' },
  points: { fontSize: 18, fontWeight: '800', color: ink('#B07A00'), textAlign: 'center' },
});
});
