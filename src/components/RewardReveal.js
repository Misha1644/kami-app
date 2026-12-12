// Показ новой вещи в стиле «открытия награды» из мобильных игр:
// • вещь влетает, быстро крутится вокруг своей оси и дальше медленно вращается на подставке,
//   с объёмом (видно «ребро» вещи) и без лучей;
// • награды-наборы (ежедневная награда, лига, серия) сначала приходят капсулой-сюрпризом:
//   ребёнок нажимает на неё, она трясётся и может повыситься в редкости (цвет и надпись),
//   на последнее нажатие лопается, и награды выскакивают по очереди.
//   Повышения честные: итоговая редкость капсулы зависит только от того, что в ней уже лежит.
// intro='flash' — без капсулы, сразу вспышка (после рулетки сундука).
// Всё на Animated без нативного драйвера — работает и в Snack (веб), и на телефоне.
import { colors, isDark, line, registerStyles, surf } from '../theme';
import { useEffect, useRef, useState } from 'react';
import { Modal, View, Text, StyleSheet, Animated, Easing, Pressable } from 'react-native';
import Svg, { Path, Circle, Ellipse } from 'react-native-svg';
import haptic from '../lib/haptics';
import { MapScenery } from './MapScenery';
import { playSfx, stopSfx } from './LessonFx';
import { rarityOf } from '../lib/rarity';
import Kami from './Kami';
import Chest from './Chest';
import { Coin, Snowflake } from './icons';
import UserAvatar from './UserAvatar';
import { BgSwatch } from './Background';
import { Button } from './ui';
import { tr, itemTitle } from '../i18n';

const SPARKS = 12;

// Цвет лучей по цене вещи — те же ступени, что у редкости в сундуке.
function tint(price = 0, exclusive, pack) {
  if (pack && !exclusive) return { ray: '#FFC83D', glow: '#FFF1C2', label: '' };
  if (exclusive) return { ray: '#FF8A3D', glow: '#FFE2C7', label: tr('ЭКСКЛЮЗИВ · ЗА СЕРИЮ') };
  if (price >= 10000) return { ray: '#FFD84D', glow: '#FFF3B0', label: tr('ЛЕГЕНДАРНОЕ!') };
  if (price >= 4000) return { ray: '#F87171', glow: '#FEE2E2', label: tr('МИФИЧЕСКОЕ!') };
  if (price >= 600) return { ray: '#E066F0', glow: '#F6D6FB', label: tr('ЗАСЕКРЕЧЕННОЕ!') };
  if (price >= 300) return { ray: '#A47CFF', glow: '#E4D9FF', label: tr('РЕДКОЕ!') };
  return { ray: '#6FA8FF', glow: '#D6E6FF', label: '' };
}

// Как в Brawl Stars: пока вещь крутится — фон приложения (светлый или тёмный, как в оформлении); потом экран цвета редкости.
// Чем реже вещь, тем дольше она крутится.
const RARITY_SCREEN = {
  common: { bg: '#7B8794', ms: 1400 },
  uncommon: { bg: '#1E9E55', ms: 1800 },
  rare: { bg: '#2F6FE4', ms: 2300 },
  epic: { bg: '#8B5CF6', ms: 2900 },
  mythic: { bg: '#DC2626', ms: 3600 },
  legend: { bg: '#E59F00', ms: 4600 },
};
function screenFor(item) {
  if (item?.exclusive) return { bg: '#F2711C', ms: 3000 };
  const r = rarityOf(item?.price || 0);
  return RARITY_SCREEN[r?.key] || { bg: '#3D7BF2', ms: 1600 };
}

// Тень под крутящейся вещью: сужается, когда вещь повёрнута ребром.
const SHADOW_STEPS = Array.from({ length: 33 }, (_, i) => i / 8); // 0…4 оборота
const SHADOW_SCALE = SHADOW_STEPS.map((x) => Math.round((0.35 + 0.65 * Math.abs(Math.cos(2 * Math.PI * x))) * 100) / 100);

const HEADLINE = { avatar: 'НОВЫЙ АВАТАР!', color: 'НОВЫЙ ЦВЕТ КАМИ!', bg: 'НОВЫЙ ФОН!', music: 'НОВАЯ МУЗЫКА!', hat: 'НОВЫЙ ГОЛОВНОЙ УБОР!', world: 'НОВЫЙ МИР!' };

// Объёмное вращение: за лицевой стороной лежат затемнённые копии вещи — «толщина».
// При повороте они расходятся вбок на sin(угла), и видно ребро, как у монеты.
const DEPTH_LAYERS = 14;
const DEPTH_STEP = 1.5;
const TURN_STEPS = Array.from({ length: 65 }, (_, i) => i / 16); // 0…4 оборота
const sinOut = (mult) => TURN_STEPS.map((x) => Math.round(Math.sin(2 * Math.PI * x) * mult * 100) / 100);

// muted — пока крутится: вещь показана серым силуэтом (SilhouetteArt), ребро чуть темнее.
function Spinner({ turn, children, muted }) {
  const rotateY = turn.interpolate({ inputRange: [0, 4], outputRange: ['0deg', '1440deg'] });
  const layers = [];
  for (let k = DEPTH_LAYERS; k >= 1; k -= 1) {
    const dx = turn.interpolate({ inputRange: TURN_STEPS, outputRange: sinOut(-k * DEPTH_STEP) });
    layers.push(
      <Animated.View
        key={k}
        pointerEvents="none"
        style={[styles.depth, { filter: muted ? 'brightness(0.8)' : k === DEPTH_LAYERS ? 'brightness(0.75)' : 'brightness(0.5)', transform: [{ perspective: 800 }, { translateX: dx }, { rotateY }] }]}
      >
        {children}
      </Animated.View>,
    );
  }
  return (
    // Весь силуэт — одним слоем полупрозрачного чёрного: на белом экране выходит ровный серый.
    <View style={styles.spinner}>
      {layers}
      <Animated.View style={[{ transform: [{ perspective: 800 }, { rotateY }] }, null]}>{children}</Animated.View>
    </View>
  );
}

function Star({ color, size = 18 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 0 L14.6 9.4 L24 12 L14.6 14.6 L12 24 L9.4 14.6 L0 12 L9.4 9.4 Z" fill={color} />
    </Svg>
  );
}

// Капсула-сюрприз для наборов. Уровни редкости — от обычной до легендарной.
const DROP_LEVELS = [
  { color: '#4F8EF7', dark: '#2F64C4', label: 'ОБЫЧНАЯ' },
  { color: '#9B6BFF', dark: '#6A3FD6', label: 'РЕДКАЯ' },
  { color: '#E35BEA', dark: '#A9309F', label: 'ЭПИЧЕСКАЯ' },
  { color: '#FFC83D', dark: '#D18F00', label: 'ЛЕГЕНДАРНАЯ' },
];

// Какой редкости капсула — только по её содержимому.
function dropLevel(item) {
  const value = (item.coins || 0) + (item.freeze || 0) * 60 + (item.chests || 0) * 120;
  if (value >= 150) return 3;
  if (value >= 80) return 2;
  if (value >= 30) return 1;
  return 0;
}

function DropOrb({ level, size = 170 }) {
  const l = DROP_LEVELS[level];
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      <Ellipse cx={60} cy={112} rx={34} ry={6} fill="#000000" opacity={0.25} />
      <Circle cx={60} cy={58} r={50} fill={l.dark} />
      <Circle cx={60} cy={54} r={46} fill={l.color} />
      <Path d="M18 60 Q60 78 102 60" fill="none" stroke={l.dark} strokeWidth={6} opacity={0.6} />
      <Ellipse cx={42} cy={32} rx={14} ry={9} fill="#FFFFFF" opacity={0.55} />
      <Circle cx={60} cy={60} r={17} fill="#FFFFFF" />
      <Path d="M54 55 Q54 48 60 48 Q66 48 66 54 Q66 58 61 60 L61 64" fill="none" stroke={l.dark} strokeWidth={5} strokeLinecap="round" />
      <Circle cx={61} cy={71} r={3} fill={l.dark} />
    </Svg>
  );
}

// Награды из капсулы выскакивают по очереди.
function PopIn({ index, children }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.delay(index * 380),
      Animated.spring(v, { toValue: 1, friction: 4, tension: 80, useNativeDriver: false }),
    ]).start();
  }, []);
  const y = v.interpolate({ inputRange: [0, 1], outputRange: [40, 0] });
  return <Animated.View style={{ opacity: v, transform: [{ translateY: y }, { scale: v }] }}>{children}</Animated.View>;
}

function CountUp({ to, style }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const v = new Animated.Value(0);
    const id = v.addListener(({ value }) => setN(Math.round(value)));
    Animated.timing(v, { toValue: to, duration: Math.min(1200, 350 + to * 12), delay: 250, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => v.removeListener(id);
  }, [to]);
  return <Text style={style}>+{n}</Text>;
}

// Силуэт вещи, пока она крутится: форма видна, а что именно выпало — нет.
const SIL = '#9AA0A8';
const SIL_LIGHT = '#D3D7DC';
function SilhouetteArt({ item }) {
  if (item.kind === 'color') return <Kami size={150} silhouette={SIL} hat={null} />;
  if (item.kind === 'hat') return <Kami size={150} silhouette={SIL} hat={item.value} />;
  if (item.kind === 'avatar') {
    const m = /^a:([a-z-]+)/.exec(item.value || '');
    if (m) return <UserAvatar value={`a:${m[1]}~${SIL}~${SIL_LIGHT}`} size={130} />;
    return <View style={[styles.silCircle]} />;
  }
  if (item.kind === 'world') return <View style={[styles.silRect, { width: 200, height: 136, borderRadius: 18 }]} />;
  return <View style={[styles.silRect, { width: 170, height: 120, borderRadius: 14 }]} />;
}

function ItemArt({ item, kamiColor, silhouette }) {
  if (silhouette && item.kind !== 'pack') return <SilhouetteArt item={item} />;
  // Набор: монеты (с отсчётом), заморозка и/или сундуки.
  if (item.kind === 'pack') {
    const many = [item.coins, item.freeze, item.chests].filter(Boolean).length > 1;
    return (
      <View style={styles.pack}>
        {!!item.coins && (
          <PopIn index={0}><View style={styles.packRow}><Coin size={many ? 64 : 96} /><CountUp to={item.coins} style={styles.packText} /></View></PopIn>
        )}
        {!!item.freeze && (
          <PopIn index={item.coins ? 1 : 0}><View style={styles.packRow}>
            <View style={[styles.freeze, many && { width: 64, height: 64, borderRadius: 32 }]}><Snowflake size={many ? 38 : 60} color="#FFFFFF" /></View>
            <Text style={styles.packText}>+{item.freeze}</Text>
          </View></PopIn>
        )}
        {!!item.chests && (
          <PopIn index={(item.coins ? 1 : 0) + (item.freeze ? 1 : 0)}><View style={styles.packRow}>
            <Chest type={item.chestType || 'skin'} size={many ? 80 : 130} />
            {item.chests > 1 && <Text style={styles.packText}>×{item.chests}</Text>}
          </View></PopIn>
        )}
      </View>
    );
  }
  if (item.kind === 'music') return <View style={styles.note}><Text style={styles.noteText}>♪</Text></View>;
  if (item.kind === 'avatar') return <UserAvatar value={item.value} size={130} kamiColor={kamiColor} />;
  if (item.kind === 'color') return <Kami size={150} color={item.value} />;
  if (item.kind === 'hat') return <Kami size={150} color={kamiColor} hat={item.value} />;
  if (item.kind === 'world') {
    return (
      <View style={{ width: 200, height: 136, borderRadius: 18, overflow: 'hidden', borderWidth: 3, borderColor: line('#FFFFFF') }}>
        <MapScenery width={200} height={136} points={[]} kind={item.value} dark={false} seed={7} preview />
      </View>
    );
  }
  return <BgSwatch value={item.value} style={styles.bg} />;
}

export default function RewardReveal({ item, kamiColor, intro = 'flash', showPrice = false, onEquip, action, onClose }) {
  const isPack = item?.kind === 'pack';
  const withDrop = isPack && intro !== 'flash';
  const spinFirst = !isPack; // вещи сначала крутятся на белом экране
  const [stage, setStage] = useState(withDrop ? 'drop' : spinFirst ? 'spin' : 'reveal'); // drop | spin | reveal
  const scr = screenFor(item);
  const colorIn = useRef(new Animated.Value(0)).current; // 0 — белый экран, 1 — цвет редкости
  const turnRaw = useRef(new Animated.Value(0)).current; // обороты без ограничения
  const turnMod = useRef(Animated.modulo(turnRaw, 4)).current;
  const [error, setError] = useState('');
  const target = isPack ? dropLevel(item) : 0;
  const [level, setLevel] = useState(0);
  const [taps, setTaps] = useState(0);
  const busyTap = useRef(false);

  const fade = useRef(new Animated.Value(0)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const orbScale = useRef(new Animated.Value(1)).current;
  const hint = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;
  const bob = useRef(new Animated.Value(0)).current;
  const turn = useRef(new Animated.Value(0)).current; // вращение вещи вокруг своей оси (в оборотах)
  const pop = useRef(new Animated.Value(0)).current;
  const burst = useRef(new Animated.Value(0)).current;
  const drop = useRef(new Animated.Value(0)).current;

  const t = isPack && withDrop
    ? { ray: DROP_LEVELS[target].color, glow: '#FFFFFF', label: tr(DROP_LEVELS[target].label) }
    : tint(item?.price, item?.exclusive, isPack);
  const rare = !isPack && !item?.exclusive ? rarityOf(item?.price || 0) : null;
  const label = rare ? `${rare.label}!` : t.label;

  // Пока открыто окно: вещь парит, подсказка у капсулы мигает.
  useEffect(() => {
    if (!item) return;
    const loops = [
      // вещь мягко покачивается вверх-вниз, будто парит
      Animated.loop(Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
        Animated.timing(bob, { toValue: 0, duration: 1300, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
      ])),
      Animated.loop(Animated.sequence([
        Animated.timing(hint, { toValue: 1, duration: 500, useNativeDriver: false }),
        Animated.timing(hint, { toValue: 0, duration: 500, useNativeDriver: false }),
      ])),
    ];
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [item?.id]);

  // Появление: фон, затем капсула (наборы) или сразу вещь.
  useEffect(() => {
    if (!item) return;
    fade.setValue(0); flash.setValue(0); pop.setValue(0); burst.setValue(0); drop.setValue(0);
    shake.setValue(0); turn.setValue(0); orbScale.setValue(withDrop ? 0.2 : 1);
    colorIn.setValue(0); turnRaw.setValue(0);
    setLevel(0); setTaps(0); busyTap.current = false;
    setStage(withDrop ? 'drop' : spinFirst ? 'spin' : 'reveal');
    const steps = [Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: false })];
    if (withDrop) {
      steps.push(Animated.spring(orbScale, { toValue: 1, friction: 4, tension: 60, useNativeDriver: false }));
      Animated.sequence(steps).start();
    } else if (spinFirst) {
      Animated.sequence(steps).start(spin);
    } else {
      Animated.sequence(steps).start(reveal);
    }
    return () => stopSfx('spin');
  }, [item?.id]);

  // Нажал во время кручения — сразу показать вещь (долгое кручение у редких можно пропустить).
  function skipSpin() {
    if (stage !== 'spin') return;
    turnRaw.stopAnimation((v) => {
      stopSfx('spin');
      reveal(Math.ceil(v || 0));
    });
  }

  // Кручение на белом экране: быстро, потом всё медленнее и останавливается лицом к ребёнку.
  function spin() {
    setStage('spin');
    playSfx('spin');
    haptic.tap();
    const turns = Math.max(4, Math.round(scr.ms / 300));
    pop.setValue(0);
    Animated.parallel([
      Animated.spring(pop, { toValue: 1, friction: 6, tension: 70, useNativeDriver: false }),
      Animated.timing(turnRaw, { toValue: turns, duration: scr.ms, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
    ]).start(({ finished }) => {
      if (!finished) return;
      stopSfx('spin');
      reveal(turns);
    });
  }

  // Вспышка → вещь влетает, делает несколько быстрых оборотов и дальше медленно крутится.
  function reveal(fromTurn) {
    setStage('reveal');
    haptic.success();
    playSfx(spinFirst ? 'reveal' : 'correct');
    if (spinFirst) {
      Animated.timing(colorIn, { toValue: 1, duration: 260, useNativeDriver: false }).start();
      // дальше вещь медленно вращается (круг замыкается без рывка: обороты кратны целому)
      const from = typeof fromTurn === 'number' ? fromTurn : 0;
      turnRaw.setValue(from);
      Animated.loop(Animated.timing(turnRaw, { toValue: from + 1, duration: 4500, easing: Easing.linear, useNativeDriver: false })).start();
    }
    Animated.parallel([
      Animated.sequence([
        Animated.timing(flash, { toValue: 1, duration: 90, useNativeDriver: false }),
        Animated.timing(flash, { toValue: 0, duration: 380, useNativeDriver: false }),
      ]),
      Animated.spring(pop, { toValue: 1, friction: 5, tension: 60, useNativeDriver: false }),
      Animated.timing(burst, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
      Animated.sequence([
        Animated.delay(250),
        Animated.spring(drop, { toValue: 1, friction: 5, useNativeDriver: false }),
      ]),
    ]).start();
    if (!isPack && !spinFirst) {
      Animated.timing(turn, { toValue: 3, duration: 1500, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(({ finished }) => {
        if (!finished) return;
        // 3 и 4 оборота — одно и то же положение, поэтому круг замыкается без рывка.
        Animated.loop(Animated.timing(turn, { toValue: 4, duration: 4500, easing: Easing.linear, useNativeDriver: false })).start();
      });
    }
  }

  // Нажатие на капсулу: тряска; пока не дошли до её настоящей редкости — повышение,
  // иначе капсула лопается.
  function tapDrop() {
    if (busyTap.current) return;
    busyTap.current = true;
    const n = taps + 1;
    setTaps(n);
    const wobble = (to) => Animated.timing(shake, { toValue: to, duration: 55, useNativeDriver: false });
    const upgrade = level < target;
    haptic.drop();
    Animated.parallel([
      Animated.sequence([wobble(1), wobble(-1), wobble(1), wobble(-1), wobble(0)]),
      Animated.sequence([
        Animated.timing(orbScale, { toValue: upgrade ? 1.25 : 1.4, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: false }),
        Animated.spring(orbScale, { toValue: upgrade ? 1.05 : 1.4, friction: 4, useNativeDriver: false }),
      ]),
    ]).start(() => {
      if (upgrade) {
        setLevel((l) => l + 1);
        haptic.success();
        playSfx('combo');
        flash.setValue(0.7);
        Animated.timing(flash, { toValue: 0, duration: 350, useNativeDriver: false }).start();
        busyTap.current = false;
      } else {
        reveal();
      }
    });
  }

  if (!item) return null;

  const wiggle = shake.interpolate({ inputRange: [-1, 1], outputRange: ['-14deg', '14deg'] });
  const bobY = bob.interpolate({ inputRange: [0, 1], outputRange: [6, -6] });
  const titleY = drop.interpolate({ inputRange: [0, 1], outputRange: [-80, 0] });
  const lvl = DROP_LEVELS[level];
  // Мягкая тень под вещью, как в Brawl Stars: темнее на белом, сужается при повороте ребром.
  const shadow = (
    <Animated.View
      pointerEvents="none"
      style={[styles.shadow, {
        opacity: colorIn.interpolate({ inputRange: [0, 1], outputRange: [isDark() ? 0.6 : 0.22, 0.3] }), // на тёмном фоне тень гуще, чтобы была видна
        transform: [{ scaleX: turnMod.interpolate({ inputRange: SHADOW_STEPS, outputRange: SHADOW_SCALE }) }],
      }]}
    />
  );

  return (
    <Modal transparent animationType="none" visible onRequestClose={onClose}>
      <Animated.View style={[styles.backdrop, { opacity: fade }, spinFirst && {
        backgroundColor: colorIn.interpolate({ inputRange: [0, 1], outputRange: [colors.bg, scr.bg] }),
      }]}>
        <View style={styles.center}>
          {stage === 'spin' ? (
            <Pressable
              style={styles.stage}
              onPress={skipSpin}
              accessibilityRole="button"
              accessibilityLabel={tr('Открываем… Нажми, чтобы показать сразу')}
              accessibilityLiveRegion="polite"
            >
              {shadow}
              <Animated.View style={{ transform: [{ scale: pop }] }}>
                <Spinner turn={turnMod} muted><ItemArt item={item} kamiColor={kamiColor} silhouette /></Spinner>
              </Animated.View>
            </Pressable>
          ) : stage === 'drop' ? (
            <>
              <Text style={[styles.rarity, { color: lvl.color }]}>{tr(lvl.label)}</Text>
              <Text style={styles.headline}>{item.headline || tr('НАГРАДА!')}</Text>
              <View style={styles.stage}>
                <Pressable
                  onPress={tapDrop}
                  accessibilityRole="button"
                  accessibilityLabel={tr('Открыть награду')}
                  hitSlop={30}
                >
                  <Animated.View style={{ transform: [{ rotate: wiggle }, { scale: orbScale }] }}>
                    <DropOrb level={level} />
                  </Animated.View>
                </Pressable>
              </View>
              <Animated.Text style={[styles.tapHint, { opacity: hint.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) }]}>
                {taps === 0 ? tr('Нажми на капсулу!') : tr('Ещё!')}
              </Animated.Text>
            </>
          ) : (
            <>
              <Animated.View style={[styles.title, { opacity: drop, transform: [{ translateY: titleY }] }]}>
                {!!label && <Text style={[styles.rarity, { color: spinFirst ? '#FFFFFF' : t.ray }, spinFirst && styles.rarityOnColor]}>{label}</Text>}
                <Text style={styles.headline}>{item.headline || tr(HEADLINE[item.kind] || 'НОВАЯ ВЕЩЬ!')}</Text>
              </Animated.View>

              <View style={styles.stage}>
                {!isPack && (spinFirst ? shadow : <View style={styles.pedestal} />)}
                {Array.from({ length: SPARKS }, (_, i) => {
                  const a = (i / SPARKS) * Math.PI * 2;
                  const dist = 110 + (i % 3) * 25;
                  return (
                    <Animated.View
                      key={i}
                      style={[styles.spark, {
                        opacity: burst.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }),
                        transform: [
                          { translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(a) * dist] }) },
                          { translateY: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(a) * dist] }) },
                          { scale: burst.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.3, 1.3, 0.6] }) },
                        ],
                      }]}
                    >
                      <Star color={i % 2 ? '#FFFFFF' : t.ray} size={i % 3 === 0 ? 22 : 14} />
                    </Animated.View>
                  );
                })}
                <Animated.View style={{ transform: [{ translateY: isPack ? 0 : bobY }, { scale: pop }] }}>
                  {isPack ? <ItemArt item={item} kamiColor={kamiColor} /> : (
                    <Spinner turn={spinFirst ? turnMod : turn}><ItemArt item={item} kamiColor={kamiColor} /></Spinner>
                  )}
                </Animated.View>
              </View>

              <Animated.View style={[styles.bottom, { opacity: drop }]}>
                {!!itemTitle(item) && <Text style={styles.name}>{itemTitle(item)}</Text>}
                {!!item.extra && <Text style={styles.extra}>{item.extra}</Text>}
                {showPrice && item.price > 0 && (
                  <View style={styles.price}>
                    <Coin size={22} />
                    <Text style={styles.priceText}>{tr('стоит {0}', String(item.price).replace(/\B(?=(\d{3})+(?!\d))/g, ' '))}</Text>
                  </View>
                )}
                {!!error && <Text style={styles.error}>{error}</Text>}
                <View style={styles.buttons}>
                  {onEquip && item.kind !== 'pack' && item.kind !== 'music' && item.kind !== 'world' && (
                    <Button
                      title={item.kind === 'color' || item.kind === 'hat' ? tr('Надеть на Ками') : tr('Поставить')}
                      onPress={async () => {
                        try { await onEquip(item.id); onClose(); } catch (e) { setError(e.message); }
                      }}
                    />
                  )}
                  {action && <Button title={action.title} onPress={() => { onClose(); action.onPress(); }} />}
                  <Button title={tr('Круто!')} variant={action || (onEquip && item.kind !== 'pack') ? 'secondary' : 'primary'} onPress={onClose} />
                </View>
              </Animated.View>
            </>
          )}
        </View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.flash, { opacity: flash }]} />
      </Animated.View>
    </Modal>
  );
}

let styles;
registerStyles(() => {
  styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(10,14,30,0.88)' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 },
  stage: { width: 300, height: 300, alignItems: 'center', justifyContent: 'center' },
  spinner: { alignItems: 'center', justifyContent: 'center' },
  depth: { position: 'absolute' },
  spark: { position: 'absolute' },
  bg: { width: 170, height: 120, borderRadius: 14, borderWidth: 3, borderColor: line('#FFFFFF') },
  title: { alignItems: 'center', gap: 2 },
  rarity: { fontSize: 15, fontWeight: '900', letterSpacing: 2 },
  headline: {
    fontSize: 30, fontWeight: '900', color: '#FFFFFF', textAlign: 'center', letterSpacing: 0.5,
    textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 0,
  },
  bottom: { alignSelf: 'stretch', alignItems: 'center', gap: 12 },
  name: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
  buttons: { alignSelf: 'stretch', gap: 10, maxWidth: 360, width: '100%' },
  error: { fontSize: 14, color: '#FDA29B' },
  price: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.12)', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999 },
  priceText: { fontSize: 17, fontWeight: '800', color: '#FDE68A' },
  extra: { fontSize: 16, fontWeight: '700', color: '#FDE68A', textAlign: 'center' },
  pack: { alignItems: 'center', gap: 6 },
  note: { width: 140, height: 140, borderRadius: 70, backgroundColor: '#7A5AF8', borderWidth: 5, borderColor: line('#FFFFFF'), alignItems: 'center', justifyContent: 'center' },
  noteText: { fontSize: 84, fontWeight: '900', color: '#FFFFFF', marginTop: -8 },
  freeze: { width: 100, height: 100, borderRadius: 50, backgroundColor: '#4A90D9', alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: line('#FFFFFF') },
  packRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  packText: { fontSize: 40, fontWeight: '900', color: '#FDE68A', textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 0 },
  flash: { backgroundColor: surf('#FFFFFF') },
  tapHint: { fontSize: 20, fontWeight: '900', color: '#FFFFFF', marginTop: 8 },
  silRect: { backgroundColor: SIL },
  silCircle: { width: 130, height: 130, borderRadius: 65, backgroundColor: SIL },
  shadow: { position: 'absolute', bottom: 46, width: 150, height: 26, borderRadius: 75, backgroundColor: '#000000' },
  rarityOnColor: { textShadowColor: 'rgba(0,0,0,0.35)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0, fontSize: 17 },
  pedestal: { position: 'absolute', bottom: 34, width: 170, height: 34, borderRadius: 85, backgroundColor: 'rgba(255,255,255,0.18)' },
});
});
