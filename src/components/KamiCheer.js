// Ками подбадривает посреди урока (как в Duolingo): выпрыгивает снизу с облачком
// «¡Muy bien! Отличная работа!», немного машет и сам прячется. Нажатия не перехватывает.
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Kami from './Kami';
import { colors } from '../theme';
import { tr } from '../i18n';

export const KAMI_CHEERS = [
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

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, bottom: 110, alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  bubble: {
    backgroundColor: '#FFFFFF', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 40, maxWidth: 220,
    borderWidth: 2, borderColor: colors.greenBar,
    shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 4,
  },
  es: { fontSize: 18, fontWeight: '900', color: colors.greenDark },
  ru: { fontSize: 14, fontWeight: '700', color: colors.text },
  tail: { position: 'absolute', left: -9, bottom: 12, width: 16, height: 16, backgroundColor: '#FFFFFF', borderLeftWidth: 2, borderBottomWidth: 2, borderColor: colors.greenBar, transform: [{ rotate: '45deg' }] },
});
