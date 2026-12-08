// Зима: падающие снежинки поверх экрана (как в Tutto) и проверка «сейчас зима?».
// Снег не перехватывает нажатия; при «Уменьшить движение» в настройках телефона его нет.
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

// Зимний сезон: с 1 декабря по 10 января.
export function isWinter(date = new Date()) {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  return m === 12 || (m === 1 && d <= 10);
}

const FLAKES = 18;

export default function Snow() {
  const { width, height } = useWindowDimensions();
  const [reduced, setReduced] = useState(false);
  const flakes = useRef(
    Array.from({ length: FLAKES }, () => ({
      v: new Animated.Value(0),
      x: Math.random(),
      size: 10 + Math.random() * 10,
      dur: 7000 + Math.random() * 6000,
      delay: Math.random() * 6000,
      drift: (Math.random() - 0.5) * 60,
    })),
  ).current;

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (reduced) return undefined;
    const loops = flakes.map((f) =>
      Animated.loop(Animated.sequence([Animated.delay(f.delay), Animated.timing(f.v, { toValue: 1, duration: f.dur, easing: Easing.linear, useNativeDriver: false })])),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [reduced]);

  if (reduced) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {flakes.map((f, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: f.x * width,
            top: -30,
            opacity: 0.6,
            transform: [
              { translateY: f.v.interpolate({ inputRange: [0, 1], outputRange: [0, height + 60] }) },
              { translateX: f.v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, f.drift, 0] }) },
              { rotate: f.v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) },
            ],
          }}
        >
          <Text style={{ fontSize: f.size, color: '#8DB9EC' }} allowFontScaling={false}>❄</Text>
        </Animated.View>
      ))}
    </View>
  );
}
