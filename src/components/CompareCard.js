// После урока (не чаще раза в день): Ками выпрыгивает и рассказывает, насколько ты лучше других
// учеников — или, если учеников пока мало для честного сравнения, насколько сегодня лучше твоих прошлых дней.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, StyleSheet, Text, View } from 'react-native';
import Kami from './Kami';
import { Button } from './ui';
import { colors } from '../theme';
import { tr } from '../i18n';
import haptic from '../lib/haptics';

const TEXT = {
  others_today: 'Сегодня ты дал больше верных ответов, чем {0}% учеников Ками!',
  others_learned: 'Ты выучил больше слов, чем {0}% учеников Ками!',
  self: 'Сегодня ты ответил верно больше, чем в {0}% своих прошлых дней!',
};
const TITLE = { others_today: 'Ты в числе лучших!', others_learned: 'Настоящий знаток!', self: 'Твой лучший день!' };

export default function CompareCard({ data, kamiColor, onClose }) {
  const pop = useRef(new Animated.Value(0)).current;
  const jump = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    haptic.success();
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 60, useNativeDriver: false }).start();
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(jump, { toValue: 1, duration: 380, easing: Easing.out(Easing.quad), useNativeDriver: false }),
      Animated.timing(jump, { toValue: 0, duration: 380, easing: Easing.in(Easing.quad), useNativeDriver: false }),
      Animated.delay(600),
    ]));
    loop.start();
    // Число «набегает» от 0 до процента.
    let n = 0;
    const t = setInterval(() => {
      n = Math.min(data.pct, n + Math.max(1, Math.round(data.pct / 25)));
      setShown(n);
      if (n >= data.pct) clearInterval(t);
    }, 30);
    return () => { loop.stop(); clearInterval(t); };
  }, []);
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <View style={styles.bg}>
        <Animated.View style={[styles.card, { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }]}>
          <Animated.View style={{ transform: [{ translateY: jump.interpolate({ inputRange: [0, 1], outputRange: [0, -18] }) }] }}>
            <Kami size={150} color={kamiColor} mood="excited" />
          </Animated.View>
          <Text style={styles.title}>{tr(TITLE[data.kind])}</Text>
          <Text style={styles.big} accessibilityLabel={`${data.pct}%`}>{shown}%</Text>
          <Text style={styles.text}>{tr(TEXT[data.kind], data.pct)}</Text>
          {data.kind === 'self' && <Text style={styles.note}>{tr('Скоро здесь появится сравнение с другими учениками.')}</Text>}
          <View style={{ alignSelf: 'stretch' }}>
            <Button title={tr('Ура!')} onPress={onClose} />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: colors.card, borderRadius: 28, padding: 24, alignItems: 'center', gap: 8 },
  title: { fontSize: 24, fontWeight: '900', color: colors.text, textAlign: 'center' },
  big: { fontSize: 64, fontWeight: '900', color: colors.green },
  text: { fontSize: 17, lineHeight: 24, fontWeight: '600', color: colors.text, textAlign: 'center' },
  note: { fontSize: 12, color: colors.muted, textAlign: 'center' },
});
