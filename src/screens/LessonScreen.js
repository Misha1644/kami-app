// Урок: для каждого слова — карточка с озвучкой, затем одно из упражнений:
//   «выбери перевод», «услышь и выбери», «скажи вслух», «напиши сам»,
//   «собери фразу учителя на слух», «диктант».
// В конце, если слов 4 и больше, — «соедини пары».
// Режим повторения (review) пропускает карточки и сразу проверяет.
import KeyboardDone from '../components/KeyboardDone';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View, Text, TextInput, Pressable, StyleSheet, Modal } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Coin } from '../components/icons';
import { Button, Card } from '../components/ui';
import { colors, radius, ink, line, registerStyles, surf } from '../theme';
import { plural } from '../data/content';
import { kamiSays } from '../data/kami';
import { teacherFor, KAMI_TEACHER, pickLine } from '../data/teachers';
import Teacher from '../components/Teacher';
import Chest from '../components/Chest';
import RewardReveal from '../components/RewardReveal';
import { KamiCheerScreen, KAMI_CHEERS, FixAskScreen, LevelUpScreen } from '../components/KamiCheer';
import CompareCard, { pickFact } from '../components/CompareCard';
import { LessonProgress, FeedbackSheet, Bounce, ComboCelebration, AlmostBanner, playSfx } from '../components/LessonFx';
import { speak, setVoiceSpeed, getVoiceSpeed, checkTyped, spokenMatch, phraseTokens, tokenKey, isNearTyped, isNearPhrase } from '../lib/speech';
import PhraseBuilder from '../components/PhraseBuilder';
import haptic from '../lib/haptics';
import { useVoiceRecorder, canAutoCheck, recognizeLive } from '../lib/voice';
import { tr } from '../i18n';
import { buildGlossary, lookup } from '../data/glossary';

// 17 ноя: «напиши по-испански по русскому слову» убрано — писать только под диктовку (решение пользователя).
const KINDS = ['choose', 'listen', 'meaning', 'speak', 'dictation', 'phrase']; // meaning — испанское слово → выбрать перевод
const TYPED = ['type', 'dictation'];

// Фраза учителя годится для плиток, если в ней 3–12 слов.
// 17 ноя: только короткие фразы учителя (до 7 слов) — длинные без перевода бесполезны.
const SHORT_PHRASE = 7;
const isShortPhrase = (text) => { const n = phraseTokens(text).length; return n > 0 && n <= SHORT_PHRASE; };
const phraseOk = (w) => { const n = phraseTokens(w.teacher).length; return n >= 3 && n <= SHORT_PHRASE; };

// Слова урока (17 ноя): сначала невыученные — урок не гоняет заново то, что уже знаешь.
// До 6 новых слов; если их мало — добавляем выученные для практики (минимум 4, чтобы была «найди пару»).
const LESSON_MAX = 6;
function pickLessonWords(all, learned, plain) {
  if (plain || !learned) return all;
  const fresh = all.filter((w) => !learned[w.id]);
  const known = shuffle(all.filter((w) => learned[w.id]));
  if (!fresh.length) return known.slice(0, LESSON_MAX);
  const list = fresh.slice(0, LESSON_MAX);
  while (list.length < Math.min(4, all.length) && known.length) list.push(known.shift());
  return list;
}

// Подтверждение выхода из урока.
const SPEED_ORDER = ['normal', 'slow', 'verySlow'];
const SPEED_ICON = { normal: '1×', slow: '🐢', verySlow: '🐌' };
const SPEED_NAME = { normal: 'обычно', slow: 'чуть медленнее', verySlow: 'очень медленно' };

function ExitDialog({ resumable, onStay, onLeave }) {
  return (
    <View style={styles.dialogWrap} accessibilityViewIsModal>
      <View style={styles.dialog}>
        <Text style={styles.dialogTitle}>{tr('Выйти из урока?')}</Text>
        <Text style={styles.dialogText}>
          {resumable ? tr('Прогресс сохранится — потом продолжишь с этого места.') : tr('Это повторение придётся начать заново.')}
        </Text>
        <Button title={tr('Продолжить урок')} onPress={onStay} />
        <Button title={tr('Выйти')} variant="secondary" onPress={onLeave} />
      </View>
    </View>
  );
}

// Прерывистая линия под словом, как в Duolingo: короткие чёрточки, лишние обрезаются по ширине слова.
function Dashes({ color = '#B5BDB8' }) {
  return (
    <View style={styles.dashRow} pointerEvents="none">
      {Array.from({ length: 40 }, (_, k) => <View key={k} style={[styles.dash, { backgroundColor: color }]} />)}
    </View>
  );
}

// Испанский текст, где каждое знакомое слово подчёркнуто пунктиром; нажал — над словом перевод (как в Duolingo).
// wholeTr — перевод всей фразы сразу (нажал на любое слово — подсвечивается всё, над ним перевод).
function TapPhrase({ text, glossary, style, hint = true, tokenStyle, wholeTr }) {
  const tokens = useMemo(() => phraseTokens(text), [text]);
  const known = useMemo(() => tokens.map((_, i) => (wholeTr ? true : !!lookup(glossary, tokens, i))), [tokens, glossary, wholeTr]);
  const find = (i, t) => (wholeTr ? { from: 0, to: tokens.length - 1, text, tr: wholeTr } : lookup(glossary, tokens, i) || { from: i, to: i, text: t, tr: null });
  const [sel, setSel] = useState(null);
  useEffect(() => { setSel(null); }, [text]);
  const gap = Math.round(((StyleSheet.flatten(style)?.fontSize) || 17) * 0.3);
  return (
    <View style={{ gap: 8 }}>
      <View style={styles.tapRow} accessibilityLabel={text}>
        {tokens.map((t, i) => {
          const on = sel && i >= sel.from && i <= sel.to;
          const first = sel && sel.from === i;
          return (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityHint={known[i] ? tr('Показать перевод') : undefined}
              hitSlop={{ top: 8, bottom: 8 }}
              onPress={() => { haptic.tap(); setSel(on ? null : find(i, t)); }}
              style={[styles.tapTok, { marginRight: i < tokens.length - 1 ? gap : 0 }, first && { zIndex: 10 }]}
            >
              <Text style={[style, tokenStyle?.(i), on && styles.tapWordOn]}>{t}</Text>
              {known[i] && <Dashes color={on ? colors.greenDark : undefined} />}
              {first && (
                <View style={styles.tapPop} pointerEvents="none">
                  <Text style={styles.tapPopTr}>{sel.tr || tr('Перевода пока нет')}</Text>
                  <View style={styles.tapPopTail} />
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
      {hint && !sel && <Text style={styles.tapHint}>{tr('Нажми на слово — покажу перевод')}</Text>}
    </View>
  );
}

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function SpeakButton({ text, lang, label = tr('Послушать'), slow, disabled }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={slow ? tr('Послушать медленно') : label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={() => speak(text, { slow, lang })}
      style={({ pressed }) => [styles.speak, pressed && { opacity: 0.7 }, disabled && { opacity: 0.35 }]}
    >
      <Text style={styles.speakText}>{slow ? '🐢' : '🔊'}</Text>
    </Pressable>
  );
}

// Большая кнопка «послушать». Скорость голоса — переключатель вверху урока.
// «Не могу говорить / слушать сейчас» — как в Duolingo: такие упражнения выключаются на 10 минут (и в следующих уроках тоже).
const MUTE_MIN = 10;
const MUTE_KEY = { speak: 'kami.mute.speak', listen: 'kami.mute.listen' };
async function muteUntil(which) {
  try { return Number(await AsyncStorage.getItem(MUTE_KEY[which])) || 0; } catch (e) { return 0; }
}

function MuteSheet({ which, onClose }) {
  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <View style={styles.muteBackdrop}>
        <View style={styles.muteSheet} accessibilityLiveRegion="polite">
          <Text style={styles.muteIcon}>{which === 'speak' ? '🔇' : '🎧'}</Text>
          <Text style={styles.muteTitle}>
            {which === 'speak'
              ? tr('Упражнения на произношение будут отключены на {0} минут', MUTE_MIN)
              : tr('Упражнения на аудирование будут отключены на {0} минут', MUTE_MIN)}
          </Text>
          <Button title={tr('Продолжить')} onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

function ListenButtons({ text, lang }) {
  return (
    <View style={styles.listenRow}>
      <Pressable accessibilityRole="button" accessibilityLabel={tr('Послушать ещё раз')} onPress={() => speak(text, { lang })} style={styles.bigSpeak}>
        <Text style={styles.bigSpeakText}>🔊</Text>
      </Pressable>
    </View>
  );
}

export default function LessonScreen({ topics, topicId, review, test, kamiColor, prefs = {}, onSetVoiceSpeed, onLessonFacts, learned, onSavedChange, onAnswer, onComplete, onClose, onOpenChest, onTestScore }) {
  // test — пробная контрольная: без карточек и «найди пару», в конце оценка от 0 до 10.
  const quiz = review || test;
  const topic = topics.find((t) => t.id === topicId);
  const [words, setWords] = useState(() => pickLessonWords(topic.words, learned, quiz || topicId === 'first'));
  const glossary = useMemo(() => buildGlossary(topics), [topics]);
  // Без повторов (ошибки в конце добавляются второй раз) — для вариантов ответа и «найди пару».
  const uniq = useMemo(() => words.filter((w, i) => words.findIndex((x) => x.id === w.id) === i), [words]);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState(quiz ? 'exercise' : 'learn'); // learn → exercise → (match) → done
  const [picked, setPicked] = useState(null);
  const [typed, setTyped] = useState('');
  const [typedResult, setTypedResult] = useState(null); // 'exact' | 'accents' | 'wrong'
  const [verdict, setVerdict] = useState(null); // null | 'right' | 'wrong' — ответ на текущее упражнение
  const [gotChest, setGotChest] = useState(false); // за урок выдан сундук
  const [voiceSpeed, setVoiceSpeedState] = useState(getVoiceSpeed());
  const [speakOff, setSpeakOff] = useState(prefs.speaking === false); // выключено в профиле или «не могу говорить сейчас»
  const [listenOff, setListenOff] = useState(false); // «не могу слушать сейчас»
  const [muteSheet, setMuteSheet] = useState(null); // 'speak' | 'listen' — показать «отключены на 10 минут»
  useEffect(() => {
    const now = Date.now();
    muteUntil('speak').then((t) => { if (t > now) setSpeakOff(true); });
    muteUntil('listen').then((t) => { if (t > now) setListenOff(true); });
  }, []);
  function mute(which) {
    AsyncStorage.setItem(MUTE_KEY[which], String(Date.now() + MUTE_MIN * 60000)).catch(() => {});
    if (which === 'speak') setSpeakOff(true); else setListenOff(true);
    setMuteSheet(which);
    haptic.tap?.();
  }
  const [mistakes, setMistakes] = useState(0);
  const [combo, setCombo] = useState(0); // верных ответов подряд — для шкалы
  const comboRef = useRef(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [cheer, setCheer] = useState(null); // похвала Ками на весь экран между заданиями
  const pendingCheer = useRef(null);
  const sessionRight = useRef(0); // верных ответов в этом заходе — для похвалы
  const cheerIdx = useRef(-1);
  const pendingChest = useRef(false);
  const [compare, setCompare] = useState(null); // после урока: «лучше, чем N%»
  const [celebrate, setCelebrate] = useState(null); // { n, key } — празднование 5, 10, 15… подряд
  const [almost, setAlmost] = useState(false); // «Почти получилось!» — показать подсказку
  const [retried, setRetried] = useState(false); // вторая попытка уже дана на этом задании
  const [dragLock, setDragLock] = useState(false); // тащим слово — экран не прокручивается
  const [earned, setEarned] = useState(0);
  const earnedRef = useRef(0); // актуальное число монет для анимации в конце
  const missedRef = useRef(new Set()); // слова с ошибкой — повторим в конце
  const doneSteps = useRef(new Set()); // номера слов, на задания которых уже ответили
  const [askExit, setAskExit] = useState(false);
  const [showExample, setShowExample] = useState(false);
  const fixFrom = useRef(null); // с какого номера идут «исправления ошибок» (null — ещё не начинали)
  const [askFix, setAskFix] = useState(false); // «Исправим ошибки?» на весь экран
  const levelUpRef = useRef(null);
  const firstTryMistakes = useRef(0); // ошибки с первой попытки — для «урока без ошибок»
  const [leagueBonus, setLeagueBonus] = useState(null); // { first, perfect } из ответа сервера
  const [levelUp, setLevelUp] = useState(null); // «Новый уровень!» после статистики
  const [reveal, setReveal] = useState(null); // награда за урок большой анимацией
  // Реплики Ками: новые на каждое слово, но не меняются при перерисовке.
  // Урок ведёт учитель предмета; повторение и свои предметы — Ками.
  const teacher = (review && !test) || topic.custom ? KAMI_TEACHER : teacherFor(topic.subjectCode);
  const hello = useMemo(() => pickLine(teacher.hello), [teacher]);
  const praise = useMemo(() => pickLine(teacher.praise), [index, phase, teacher]);
  const comfort = useMemo(() => pickLine(teacher.wrong), [index, phase, teacher]);
  const ending = useMemo(() => ({
    done: pickLine(teacher.done),
    perfect: teacher === KAMI_TEACHER ? kamiSays('perfect') : tr('Ни одной ошибки! {0}', pickLine(teacher.done)),
    review: kamiSays('reviewDone'),
  }), [teacher]);

  // Продолжить урок с того места, где вышел (17 ноя). Только обычные уроки — не повторение и не контрольная.
  const resumable = !quiz && !['first', 'holiday'].includes(topicId);
  const saveKey = `kami.lesson.${topicId}`;
  const [ready, setReady] = useState(!resumable);
  const [resumed, setResumed] = useState(null); // номер слова, с которого продолжили — для плашки

  // Тип упражнения для слова: по кругу, со случайным сдвигом в начале урока.
  const [offset, setOffset] = useState(() => Math.floor(Math.random() * KINDS.length));

  useEffect(() => {
    if (!resumable) return;
    AsyncStorage.getItem(saveKey).then((raw) => {
      const s = raw ? JSON.parse(raw) : null;
      const byId = new Map(topic.words.map((w) => [w.id, w]));
      const saved = s && Array.isArray(s.ids) ? s.ids.map((id) => byId.get(id)) : null;
      const fresh = saved && saved.every(Boolean) && Date.now() - s.at < 3 * 86400000 && s.index < saved.length;
      if (fresh && (s.index > 0 || s.phase !== 'learn')) {
        setWords(saved);
        setIndex(s.index);
        setPhase(s.phase === 'match' ? 'match' : s.phase === 'exercise' ? 'exercise' : 'learn');
        setOffset(s.offset || 0);
        setMistakes(s.mistakes || 0);
        setBestCombo(s.bestCombo || 0);
        earnedRef.current = s.earned || 0;
        setEarned(s.earned || 0);
        missedRef.current = new Set(s.missed || []);
        fixFrom.current = s.fixFrom ?? null;
        firstTryMistakes.current = s.mistakes || 0;
        setResumed(s.index + 1);
        setTimeout(() => setResumed(null), 5000);
      }
    }).catch(() => {}).finally(() => setReady(true));
  }, []);

  // Запоминаем место после каждого шага; урок закончен — забываем.
  useEffect(() => {
    if (!ready || !resumable) return;
    if (phase === 'done') {
      AsyncStorage.removeItem(saveKey).catch(() => {});
      onSavedChange?.(topicId, false);
      return;
    }
    if (index === 0 && phase === 'learn') return;
    onSavedChange?.(topicId, true);
    AsyncStorage.setItem(saveKey, JSON.stringify({
      ids: words.map((w) => w.id), index, phase, offset, mistakes, bestCombo, earned: earnedRef.current, at: Date.now(),
      missed: [...missedRef.current], fixFrom: fixFrom.current,
    })).catch(() => {});
  }, [ready, phase, index]);

  function restart() {
    AsyncStorage.removeItem(saveKey).catch(() => {});
    onSavedChange?.(topicId, false);
    setResumed(null);
    setIndex(0);
    setPhase('learn');
    setMistakes(0);
    setBestCombo(0);
    earnedRef.current = 0;
    setEarned(0);
    setVerdict(null);
  }

  const word = words[index];
  let kind = KINDS[(index + offset) % KINDS.length];
  if (kind === 'speak' && speakOff) kind = 'choose';
  if (kind === 'phrase' && !phraseOk(word)) kind = 'listen';
  if (listenOff && kind === 'dictation') kind = 'type'; // написать по-русскому слову — без звука
  if (listenOff && (kind === 'listen' || kind === 'phrase')) kind = 'choose';

  const options = useMemo(() => {
    const others = shuffle(uniq.filter((w) => w.id !== word.id)).slice(0, 2);
    return shuffle([word, ...others]);
  }, [uniq, word, index]);

  // Озвучка: на карточке и в «услышь и выбери» слово звучит сразу.
  useEffect(() => {
    if (!ready) return;
    if (listenOff) return; // слушать сейчас нельзя — не включаем звук сами
    if ((phase === 'learn' && prefs.autoplay !== false) || (phase === 'exercise' && (kind === 'listen' || kind === 'dictation'))) speak(word.es, { lang: word.lang });
    if (phase === 'exercise' && kind === 'phrase') speak(word.teacher, { lang: word.lang });
  }, [ready, phase, index, kind, word]);

  // Чужие слова для плиток-обманок во «собери фразу».
  const decoys = useMemo(() => {
    const own = new Set(phraseTokens(word.teacher).map(tokenKey));
    const pool = uniq.filter((w) => w.id !== word.id).flatMap((w) => phraseTokens(w.teacher));
    return shuffle([...new Set(pool)].filter((t) => !own.has(tokenKey(t)))).slice(0, 3);
  }, [uniq, word]);

  const answered = verdict !== null;

  function record(ok) {
    setVerdict(ok ? 'right' : 'wrong');
    const n = ok ? comboRef.current + 1 : 0;
    comboRef.current = n;
    setCombo(n);
    setBestCombo((b) => Math.max(b, n));
    const milestone = ok && n >= 5 && n % 5 === 0;
    if (milestone) {
      const key = Date.now();
      setCelebrate({ n, key });
      setTimeout(() => setCelebrate((c) => (c && c.key === key ? null : c)), 1700);
    }
    if (prefs.sfx !== false) playSfx(!ok ? 'wrong' : milestone ? 'combo' : 'correct');
    if (ok) haptic.success(); else haptic.error();
    setAlmost(false);
    doneSteps.current.add(index); // на это задание уже ответили — при возврате назад не отвечаем повторно
    const fixing = fixFrom.current != null && index >= fixFrom.current;
    if (fixing) {
      // Исправление: верно — засчитываем, как будто ответил верно с первого раза; неверно — ещё раз позже.
      if (ok) {
        onAnswer(word.id, true, true, !!review);
        missedRef.current.delete(word.id);
        earnedRef.current += 1; setEarned((c) => c + 1);
        setMistakes((m) => Math.max(0, m - 1));
      }
    } else {
      onAnswer(word.id, ok, false, !!review);
      if (ok) { earnedRef.current += 1; setEarned((c) => c + 1); }
      else { firstTryMistakes.current += 1; setMistakes((m) => m + 1); if (!test) missedRef.current.add(word.id); }
    }
    // Ками хвалит на весь экран 1–2 раза за урок: на 3-м и 8-м верном ответе в этом заходе
    // (считаем заново и после продолжения урока, чтобы похвала не пропадала).
    if (ok) {
      sessionRight.current += 1;
      const n = sessionRight.current;
      if (n === 3 || n === 8) {
        cheerIdx.current = (cheerIdx.current + 1 + Math.floor(Math.random() * (KAMI_CHEERS.length - 1))) % KAMI_CHEERS.length;
        pendingCheer.current = { key: Date.now(), i: cheerIdx.current };
      }
    }
  }

  // Ошибка на одну букву / одно слово: «Почти получилось!» и вторая попытка (один раз на задание).
  function giveSecondTry() {
    setRetried(true);
    setAlmost(true);
    haptic.lift();
  }

  function choose(id) {
    if (answered) return;
    haptic.tap();
    setPicked(id);
    record(id === word.id);
  }

  function checkTypedAnswer() {
    if (answered || !typed.trim()) return;
    const r = checkTyped(typed, word.es);
    if (r === 'wrong' && !retried && isNearTyped(typed, word.es)) {
      setTypedResult('almost');
      giveSecondTry();
      return;
    }
    setTypedResult(r);
    record(r !== 'wrong');
  }

  // После урока: награда (монеты + сундук) → открыть сундук прямо здесь → статистика и слова Ками → итог урока.
  const factShown = useRef(false);
  const factRef = useRef(null);
  const [chestOpened, setChestOpened] = useState(false);
  function lessonAccuracy() {
    const total = fixFrom.current ?? words.length;
    return Math.round(((total - Math.min(mistakes, total)) / Math.max(1, total)) * 100);
  }
  function showFact() {
    if (factShown.current) return;
    factShown.current = true;
    setCompare(factRef.current || { kind: 'lesson_result', pct: lessonAccuracy() });
  }
  function openChestHere() {
    setChestOpened(true);
    onOpenChest?.(() => showFact()); // после экрана сундука — статистика
  }
  const chestChosen = useRef(false);

  function finish() {
    setPhase('done');
    if (test) onTestScore?.(Math.round(((words.length - mistakes) / Math.max(1, words.length)) * 100));
    Promise.resolve(onComplete?.(topic.id, { perfect: firstTryMistakes.current === 0 }))
      .catch(() => null)
      .then(async (res) => {
        const chest = !!res?.chest;
        levelUpRef.current = res?.levelUp || null;
        setLeagueBonus({ first: res?.first_bonus || 0, perfect: res?.perfect_bonus || 0 });
        if (chest) setGotChest(true);
        pendingChest.current = chest;
        factRef.current = !test && onLessonFacts ? await pickFact(await onLessonFacts().catch(() => null)) : null;
        const coins = earnedRef.current;
        if (!coins && !chest) { showFact(); return; }
        setReveal({
          id: `lesson-${Date.now()}`, kind: 'pack', chestType: 'lesson',
          coins, chests: chest ? 1 : 0,
          headline: test ? tr('КОНТРОЛЬНАЯ СДАНА!') : review ? tr('ПОВТОРЕНИЕ ГОТОВО!') : tr('ТЕМА ГОТОВА!'),
        });
      });
  }

  // Выход: если урок уже начат — спросить (прогресс сохранится).
  function requestClose() {
    if (index === 0 && phase === 'learn') { onClose(); return; }
    setAskExit(true);
  }

  // Назад, к предыдущему шагу. На уже отвеченные задания не отвечаем повторно — только смотрим карточку.
  const canBack = !quiz && !(phase === 'exercise' && verdict !== null) && (phase === 'exercise' || index > 0);
  function goBack() {
    if (!canBack) return;
    setPicked(null); setTyped(''); setTypedResult(null); setVerdict(null); setAlmost(false); setRetried(false);
    setShowExample(false);
    if (phase === 'exercise') setPhase('learn');
    else { setIndex(index - 1); setPhase('learn'); }
  }

  function next() {
    // Сначала — похвала Ками на весь экран (если заслужена), потом следующее задание.
    if (pendingCheer.current) {
      setCheer(pendingCheer.current);
      pendingCheer.current = null;
      return;
    }
    const atEnd = index + 1 >= words.length;
    // Все задания позади, были ошибки — Ками спрашивает «Исправим?» (как в Duolingo).
    if (atEnd && !test && fixFrom.current == null && missedRef.current.size) {
      resetAnswer();
      setAskFix(true);
      return;
    }
    // Исправляем, пока не будет верно: что снова не вышло — ещё раз в конце.
    const redo = atEnd && fixFrom.current != null ? missedWords() : [];
    if (redo.length) setWords((list) => [...list, ...redo]);
    resetAnswer();
    if (redo.length) {
      setIndex(index + 1);
      setPhase('exercise');
    } else if (index + 1 < words.length) {
      setIndex(index + 1);
      setPhase(quiz ? 'exercise' : 'learn');
    } else {
      goToEnd();
    }
  }

  function missedWords() {
    const seen = new Set();
    return words.filter((w) => missedRef.current.has(w.id) && !seen.has(w.id) && seen.add(w.id));
  }
  function goToEnd() {
    if (uniq.length >= 4 && !test) setPhase('match');
    else finish();
  }
  function startFix() {
    const redo = missedWords();
    setAskFix(false);
    if (!redo.length) { goToEnd(); return; }
    fixFrom.current = words.length;
    setWords((list) => [...list, ...redo]);
    setIndex(words.length);
    setPhase('exercise');
  }
  function skipFix() {
    setAskFix(false);
    goToEnd();
  }

  function resetAnswer() {
    setPicked(null);
    setTyped('');
    setTypedResult(null);
    setVerdict(null);
    setAlmost(false);
    setRetried(false);
    setShowExample(false);
  }

  if (phase === 'done') {
    return (
      <View style={[styles.wrap, styles.center]}>
        {!!compare && <CompareCard data={compare} accuracy={lessonAccuracy()} kamiColor={kamiColor} onClose={() => { setCompare(null); if (levelUpRef.current) { setLevelUp(levelUpRef.current); levelUpRef.current = null; } }} />}
        {!!levelUp && <LevelUpScreen data={levelUp} kamiColor={kamiColor} ContinueButton={Button} onContinue={() => setLevelUp(null)} />}
        {reveal && (
          <RewardReveal
            item={reveal}
            action={reveal.chests && onOpenChest ? { title: tr('Открыть сундук'), onPress: () => { chestChosen.current = true; openChestHere(); } } : null}
            onClose={() => {
              setReveal(null);
              // «Круто!» без сундука — сразу статистика (кнопка сундука вызывает onClose раньше своего действия).
              setTimeout(() => { if (!chestChosen.current) showFact(); }, 0);
            }}
          />
        )}
        <Teacher teacher={teacher} size={140} kamiColor={kamiColor} mood="excited" />
        <Text style={styles.h1}>{test ? tr('Пробная контрольная сдана!') : review ? tr('Повторение готово!') : tr('Тема готова!')}</Text>
        {test && (() => {
          const nota = Math.round(((words.length - mistakes) / Math.max(1, words.length)) * 100) / 10;
          const label = nota >= 9 ? 'sobresaliente' : nota >= 7 ? 'notable' : nota >= 6 ? 'bien' : nota >= 5 ? 'suficiente' : 'insuficiente';
          return (
            <View style={styles.notaCard}>
              <Text style={styles.notaValue}>{String(nota).replace('.', ',')}</Text>
              <Text style={styles.notaLabel}>{label}</Text>
              <Text style={styles.small}>
                {nota >= 5 ? tr('Так держать! К контрольной ты готов.') : tr('Повтори трудные слова ещё раз — и всё получится.')}
              </Text>
            </View>
          );
        })()}
        {teacher !== KAMI_TEACHER && <Text style={styles.teacherName}>{tr(teacher.name)} · {tr(teacher.who)}</Text>}
        <Text style={styles.mutedCenter}>{mistakes === 0 ? ending.perfect : review ? ending.review : ending.done}</Text>
        <Text style={styles.mutedCenter}>{tr('{0} Слов: {1}, ошибок: {2}.', review ? tr('Слова закреплены.') : `${topic.subject}: ${topic.title}.`, uniq.length, mistakes)}</Text>
        <View style={styles.stats}>
          <View style={[styles.stat, { borderColor: colors.greenBar }]}>
            <Text style={[styles.statHead, { backgroundColor: colors.greenBar }]}>{tr('ТОЧНОСТЬ')}</Text>
            <Text style={styles.statValue}>{lessonAccuracy()}%</Text>
          </View>
          <View style={[styles.stat, { borderColor: colors.orange }]}>
            <Text style={[styles.statHead, { backgroundColor: colors.orange }]}>{tr('ЛУЧШАЯ СЕРИЯ')}</Text>
            <Text style={styles.statValue}>🔥 {bestCombo}</Text>
          </View>
          <View style={[styles.stat, { borderColor: line('#F5B800') }]}>
            <Text style={[styles.statHead, { backgroundColor: '#F5B800' }]}>{tr('МОНЕТЫ')}</Text>
            <View style={styles.statRow}><Coin size={20} /><Text style={styles.statValue}>+{earned}</Text></View>
          </View>
        </View>
        {(() => {
          // Очки в лигу за этот урок: ответы (5, в повторении 3) + бонусы от сервера.
          const perAnswer = review && !test ? 3 : 5;
          const fromAnswers = earned * perAnswer;
          const first = leagueBonus?.first || 0;
          const perfect = leagueBonus?.perfect || 0;
          const total = fromAnswers + first + perfect;
          if (!total) return null;
          return (
            <View style={styles.leagueBox} accessible accessibilityLabel={tr('+{0} очков в лигу', total)}>
              <Text style={styles.leagueTotal}>🏆 {tr('+{0} очков в лигу', total)}</Text>
              <Text style={styles.leagueLine}>{tr('Верные ответы: {0} × {1}', earned, perAnswer)}</Text>
              {!!first && <Text style={styles.leagueLine}>{tr('Первый урок дня: +{0}', first)}</Text>}
              {!!perfect && <Text style={styles.leagueLine}>{tr('Урок без ошибок: +{0}', perfect)}</Text>}
            </View>
          );
        })()}
        {gotChest && !chestOpened && (
          <Pressable accessibilityRole="button" onPress={openChestHere} style={styles.chestGift}>
            <Chest type="lesson" size={64} />
            <View style={{ flex: 1 }}>
              <Text style={styles.chestTitle}>{tr('+1 сундук!')}</Text>
              <Text style={styles.small}>{tr('Нажми, чтобы открыть')}</Text>
            </View>
          </Pressable>
        )}
        <View style={{ alignSelf: 'stretch', gap: 8 }}>
          {gotChest && !chestOpened && <Button title={tr('Открыть сундук')} onPress={openChestHere} />}
          <Button title={tr('На главную')} variant={gotChest && !chestOpened ? 'secondary' : 'primary'} onPress={onClose} />
        </View>
      </View>
    );
  }

  if (!ready) return <View style={styles.wrap} />;

  if (phase === 'match') {
    return (
      <View style={{ flex: 1 }}>
        <MatchRound start={words.length / (words.length + 1)} words={uniq} kamiColor={kamiColor} teacher={teacher} sfx={prefs.sfx !== false} onDone={finish} onClose={() => setAskExit(true)} />
        {askExit && <ExitDialog resumable={resumable} onStay={() => setAskExit(false)} onLeave={onClose} />}
      </View>
    );
  }

  if (askFix) {
    return <FixAskScreen count={missedRef.current.size} kamiColor={kamiColor} Btn={Button} onFix={startFix} onSkip={skipFix} />;
  }

  // Похвала Ками на весь экран между заданиями.
  if (cheer) {
    return <KamiCheerScreen cheer={cheer} kamiColor={kamiColor} ContinueButton={Button} onContinue={() => { setCheer(null); next(); }} />;
  }

  const correctNow = verdict === 'right';
  const progress = (index + (phase === 'exercise' && answered ? 1 : 0)) / (words.length + (words.length >= 4 ? 1 : 0));

  const showSheet = phase === 'exercise' && answered;
  return (
    <View style={{ flex: 1 }}>
    <ScrollView scrollEnabled={!dragLock} contentContainerStyle={[styles.wrap, showSheet && { paddingBottom: 240 }]} keyboardShouldPersistTaps="handled">
      <View style={styles.top}>
        <Pressable onPress={requestClose} accessibilityRole="button" accessibilityLabel={tr('Закрыть урок')} style={styles.close}>
          <Text style={styles.closeText}>✕</Text>
        </Pressable>
        <LessonProgress value={progress} combo={combo} />
        <Text style={styles.counter}>{index + 1}/{words.length}</Text>
      </View>
      {phase === 'exercise' && fixFrom.current != null && index >= fixFrom.current && (
        <Text style={styles.fixTag}>🔁 {tr('Исправляем ошибку')}</Text>
      )}
      {canBack && (
        <Pressable onPress={goBack} accessibilityRole="button" accessibilityLabel={tr('Назад к предыдущему шагу')} hitSlop={6} style={styles.backStep}>
          <Text style={styles.backStepText}>‹ {phase === 'exercise' ? tr('К карточке слова') : tr('Предыдущее слово')}</Text>
        </Pressable>
      )}
      <View style={styles.capsRow}>
        <Teacher teacher={teacher} size={28} kamiColor={kamiColor} />
        <Text style={[styles.caps, { flex: 1 }]}>
          {test ? tr('ПРОБНАЯ КОНТРОЛЬНАЯ · {0}', topic.subject.toUpperCase()) : review ? tr('ПОВТОРЕНИЕ') : `${topic.subject.toUpperCase()} · ${topic.title.toUpperCase()}`}
        </Text>
        {/* Скорость голоса учителя: три маленькие кнопки 1× · 🐢 · 🐌; выбор сразу озвучивает слово. */}
        <View style={styles.speedGroup} accessibilityRole="radiogroup" accessibilityLabel={tr('Скорость голоса учителя')}>
          {SPEED_ORDER.map((sp) => {
            const on = voiceSpeed === sp;
            return (
              <Pressable
                key={sp}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={tr('Голос: {0}', tr(SPEED_NAME[sp]))}
                hitSlop={{ top: 8, bottom: 8 }}
                onPress={() => {
                  setVoiceSpeed(sp);
                  setVoiceSpeedState(sp);
                  if (!on) onSetVoiceSpeed?.(sp);
                  if (word) speak(phase === 'exercise' && kind === 'phrase' ? word.teacher : word.es, { lang: word.lang });
                }}
                style={[styles.speedBtn, on && styles.speedBtnOn]}
              >
                <Text style={[styles.speedText, on && styles.speedTextOn]}>{SPEED_ICON[sp]}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {!!resumed && (
        <View style={styles.resumeBar}>
          <Text style={[styles.small, { flex: 1 }]}>{tr('Продолжаем с {0}-го слова', resumed)}</Text>
          <Text style={styles.link} onPress={restart} accessibilityRole="button">{tr('Начать заново')}</Text>
        </View>
      )}

      {phase === 'learn' && index === 0 && (
        <View style={styles.helloRow}>
          <Teacher teacher={teacher} size={64} kamiColor={kamiColor} />
          <View style={styles.helloBubble}>
            <Text style={styles.teacherName}>{teacher.name}</Text>
            <Text style={styles.kamiText}>{hello}</Text>
          </View>
        </View>
      )}

      {phase === 'learn' && (
        <>
          <Card style={{ gap: 12, padding: 20 }}>
            <View style={styles.wordRow}>
              <Text style={styles.word}>{word.es}</Text>
              <View style={styles.speakPair}>
                <SpeakButton text={word.es} lang={word.lang} />
              </View>
            </View>
            <View style={styles.translationBox}>
              <Text style={styles.translationLabel}>{tr('Перевод')}</Text>
              <Text style={styles.translation}>{word.ru}</Text>
            </View>
            {!!word.teacher && word.teacher !== word.es && isShortPhrase(word.teacher) && !showExample && (
              <Pressable accessibilityRole="button" onPress={() => setShowExample(true)} style={styles.exampleButton}>
                <Text style={styles.exampleButtonText}>💬 {topic.custom ? tr('Пример') : tr('Как скажет учитель')} ›</Text>
              </Pressable>
            )}
            {!!word.teacher && word.teacher !== word.es && isShortPhrase(word.teacher) && showExample && (
              <View style={styles.teacherBox}>
                <View style={styles.wordRow}>
                  <Text style={styles.teacherLabel}>{topic.custom ? tr('Пример') : tr('Как скажет учитель')}</Text>
                  <SpeakButton text={word.teacher} lang={word.lang} label={tr('Послушать фразу')} />
                </View>
                <View style={{ paddingTop: 8 }}>
                  <TapPhrase text={word.teacher} glossary={glossary} style={styles.teacher} />
                </View>
              </View>
            )}
          </Card>
          {doneSteps.current.has(index) ? (
            // Вернулись назад к слову, на которое уже ответили, — просто идём дальше.
            <Button title={tr('Дальше')} onPress={() => { setShowExample(false); setIndex(index + 1 < words.length ? index + 1 : index); setPhase(index + 1 < words.length ? 'learn' : 'exercise'); }} />
          ) : (
            <Button title={tr('Понятно, проверь меня')} onPress={() => setPhase('exercise')} />
          )}
        </>
      )}

      {phase === 'exercise' && kind === 'choose' && (
        <>
          <Text style={styles.question}>{word.lang === 'ca-ES' ? tr('Как это по-валенсийски?') : tr('Как это по-испански?')}</Text>
          <View style={styles.promptBox}>
            <TapPhrase text={word.ru} wholeTr={word.es} hint={false} style={styles.prompt} />
          </View>
          <Options options={options} word={word} picked={picked} onChoose={choose} />
        </>
      )}

      {phase === 'exercise' && kind === 'meaning' && (
        <>
          <Text style={styles.question}>{tr('Что это значит?')}</Text>
          <View style={[styles.promptBox, styles.wordRow]}>
            <View style={{ flex: 1 }}>
              <TapPhrase text={word.es} wholeTr={word.ru} hint={false} style={styles.prompt} />
            </View>
            {!listenOff && <SpeakButton text={word.es} lang={word.lang} />}
          </View>
          <Options options={options} word={word} picked={picked} onChoose={choose} show="ru" />
        </>
      )}

      {phase === 'exercise' && kind === 'listen' && (
        <>
          <Text style={styles.question}>{tr('Послушай и выбери слово')}</Text>
          <ListenButtons text={word.es} lang={word.lang} />
          <Options options={options} word={word} picked={picked} onChoose={choose} />
        </>
      )}

      {phase === 'exercise' && kind === 'speak' && (
        <SpeakExercise
          key={word.id}
          word={word}
          glossary={glossary}
          answered={answered}
          onResult={(ok) => !answered && record(ok)}
          onSkip={() => mute('speak')}
        />
      )}

      {phase === 'exercise' && kind === 'phrase' && (
        <>
          <Text style={styles.question}>{tr('Послушай учителя и собери фразу')}</Text>
          <ListenButtons text={word.teacher} lang={word.lang} />
          <PhraseTiles
            key={word.id}
            phrase={word.teacher}
            decoys={decoys}
            answered={answered}
            retried={retried}
            onAlmost={giveSecondTry}
            onEdit={() => setAlmost(false)}
            onDragging={setDragLock}
            onCheck={(ok) => !answered && record(ok)}
          />
          {almost && <AlmostBanner text={tr('Одно слово не на месте или лишнее. Поправь и проверь ещё раз.')} />}
        </>
      )}

      {phase === 'exercise' && TYPED.includes(kind) && (
        <>
          {kind === 'type' ? (
            <>
              <Text style={styles.question}>{tr('Напиши {0}:', word.lang === 'ca-ES' ? tr('по-валенсийски') : tr('по-испански'))}</Text>
              <View style={styles.promptBox}>
                <TapPhrase text={word.ru} wholeTr={word.es} hint={false} style={styles.prompt} />
              </View>
            </>
          ) : (
            <>
              <Text style={styles.question}>{tr('Послушай и напиши, что услышал')}</Text>
              <ListenButtons text={word.es} lang={word.lang} />
            </>
          )}
          <TextInput
            style={[
              styles.input,
              typedResult === 'wrong' && styles.inputWrong,
              typedResult === 'almost' && styles.inputAlmost,
              (typedResult === 'exact' || typedResult === 'accents') && styles.inputRight,
            ]}
            value={typed}
            onChangeText={(t) => { setTyped(t); if (typedResult === 'almost') { setTypedResult(null); setAlmost(false); } }}
            editable={!answered}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={tr('Твой ответ')}
            placeholderTextColor="#8A928E"
            returnKeyType="done"
            enablesReturnKeyAutomatically
            onSubmitEditing={checkTypedAnswer}
            inputAccessoryViewID="lesson-typed"
          />
          <KeyboardDone id="lesson-typed" title={tr('Проверить')} onPress={checkTypedAnswer} disabled={answered || !typed.trim()} />
          {almost && <AlmostBanner text={tr('Ошибка в одной букве. Посмотри внимательно и попробуй ещё раз.')} />}
          {!answered && <Button title={tr('Проверить')} onPress={checkTypedAnswer} disabled={!typed.trim()} />}
          {typedResult === 'accents' && <Text style={styles.note}>{tr('Верно! Только с ударением: {0}', word.es)}</Text>}
          <Text style={styles.small}>{tr('Артикль (el, la) писать не обязательно.')}</Text>
        </>
      )}

      {phase === 'exercise' && !answered && ['listen', 'dictation', 'phrase'].includes(kind) && (
        <Button title={`🎧 ${tr('Не могу слушать сейчас')}`} variant="secondary" onPress={() => mute('listen')} />
      )}

    </ScrollView>
    {!!muteSheet && <MuteSheet which={muteSheet} onClose={() => setMuteSheet(null)} />}
    {celebrate && (
      <ComboCelebration
        key={celebrate.key}
        count={celebrate.n}
        face={<Teacher teacher={teacher} size={72} kamiColor={kamiColor} mood="excited" />}
      />
    )}
    {showSheet && (
      <FeedbackSheet
        key={`${index}-${verdict}`}
        ok={correctNow}
        title={correctNow ? praise : tr('Правильный ответ:')}
        lines={correctNow
          ? [typedResult === 'accents' ? tr('Только с ударением: {0}', word.es) : null]
          : [kind === 'phrase' ? `«${word.teacher}»` : `${word.es} — ${word.ru}`, (test ? tr('Вернёмся к нему в повторении.') : fixFrom.current != null && index >= fixFrom.current ? tr('Попробуем ещё раз чуть позже.') : tr('В конце урока можно будет исправить.'))]}
        extra={<SpeakButton text={kind === 'phrase' ? word.teacher : word.es} lang={word.lang} />}
        onNext={next}
      />
    )}
    {askExit && <ExitDialog resumable={resumable} onStay={() => setAskExit(false)} onLeave={onClose} />}
    </View>
  );
}

// «Собери фразу»: плитки можно нажимать или перетаскивать (см. PhraseBuilder).
function PhraseTiles({ phrase, decoys, answered, retried, onAlmost, onEdit, onDragging, onCheck }) {
  const tokens = useMemo(() => phraseTokens(phrase), [phrase]);
  const bank = useMemo(() => shuffle([...tokens, ...decoys].map((t, i) => ({ i, t }))), [tokens, decoys]);
  return (
    <PhraseBuilder
      tokens={tokens}
      bank={bank}
      answered={answered}
      onDragging={onDragging}
      onEdit={onEdit}
      check={(got, want) => {
        if (got.map(tokenKey).join(' ') === want.map(tokenKey).join(' ')) return 'right';
        if (!retried && isNearPhrase(got, want)) { onAlmost(); return 'almost'; }
        return 'wrong';
      }}
      onCheck={onCheck}
    />
  );
}

// «Скажи вслух». В браузере Ками сам проверяет произношение; на телефоне
// ученик записывает себя, слушает и сравнивает с Ками.
function SpeakExercise({ word, glossary, answered, onResult, onSkip }) {
  const auto = canAutoCheck();
  const voice = useVoiceRecorder();
  const [listening, setListening] = useState(false);
  const [lit, setLit] = useState([]); // какие слова уже прозвучали верно — загораются, как в Duolingo
  const [miss, setMiss] = useState(false); // «не то» — пауза перед следующей попыткой
  const [tries, setTries] = useState(0);
  const [autoFailed, setAutoFailed] = useState(false);
  const useAuto = auto && !autoFailed;
  const tokens = useMemo(() => word.es.split(/\s+/).filter(Boolean), [word.es]);
  const MAX_TRIES = 3;

  // Новое слово — всё сначала.
  useEffect(() => { setLit([]); setMiss(false); setTries(0); }, [word.id]);

  async function sayIt() {
    setListening(true);
    setMiss(false);
    setLit([]);
    let best = [];
    const light = (text) => {
      const m = spokenMatch(text, word.es);
      // Слово, загоревшееся раз, не гаснет (распознавание по ходу может «передумывать»).
      best = m.matched.map((x, i) => x || !!best[i]);
      setLit(best);
      return m.ok;
    };
    try {
      const variants = await recognizeLive(word.lang, { onPartial: light, isDone: (t) => spokenMatch(t, word.es).ok });
      const ok = variants.some((v) => light(v));
      setListening(false);
      if (ok) {
        setLit(tokens.map(() => true));
        onResult(true);
        return;
      }
      const n = tries + 1;
      setTries(n);
      if (n >= MAX_TRIES) { onResult(false); return; }
      // Не то — ничего не загорается; через секунду можно ещё раз.
      setLit([]);
      setMiss(true);
      setTimeout(() => setMiss(false), 1200);
    } catch (e) {
      setListening(false);
      if (String(e.message).includes('not-allowed') || String(e.message).includes('unsupported')) setAutoFailed(true);
      else { setMiss(true); setTimeout(() => setMiss(false), 1200); }
    }
  }

  return (
    <View style={{ gap: 14 }}>
      <Text style={styles.question}>{tr('Скажи вслух')}</Text>
      <Card style={{ gap: 6, padding: 16 }}>
        <View style={styles.wordRow}>
          <View style={{ flex: 1 }}>
            <TapPhrase
              text={word.es}
              glossary={glossary}
              hint={false}
              style={styles.word}
              tokenStyle={useAuto ? (i) => (lit[i] || answered ? styles.spokenOn : listening ? styles.spokenWait : null) : undefined}
            />
          </View>
          <View style={styles.speakPair}>
            <SpeakButton text={word.es} lang={word.lang} label={tr('Послушать Ками')} disabled={voice.playing} />
          </View>
        </View>
        <Text style={styles.translation}>{word.ru}</Text>
      </Card>

      {useAuto ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr('Нажми и скажи слово')}
            disabled={listening || answered || miss}
            onPress={sayIt}
            style={[styles.mic, listening && styles.micOn, (answered || miss) && { opacity: 0.5 }]}
          >
            <Text style={styles.micIcon}>🎤</Text>
            <Text style={styles.micText}>
              {listening ? tr('Слушаю…') : tries > 0 ? tr('Ещё попытка') : tr('Нажми и скажи')}
            </Text>
          </Pressable>
          {!answered && tries > 0 && !listening && (
            <Text style={styles.small}>
              {miss ? tr('Не совсем. Послушай Ками и попробуй ещё раз…') : tr('Попытка {0} из {1}', tries + 1, MAX_TRIES)}
            </Text>
          )}
        </>
      ) : (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={voice.recording ? tr('Остановить запись') : tr('Записать свой голос')}
            disabled={answered}
            onPress={voice.recording ? voice.stop : voice.start}
            style={[styles.mic, voice.recording && styles.micOn, answered && { opacity: 0.5 }]}
          >
            <Text style={styles.micIcon}>{voice.recording ? '⏹' : '🎤'}</Text>
            <Text style={styles.micText}>{voice.recording ? tr('Стоп') : voice.uri ? tr('Записать ещё раз') : tr('Записать себя')}</Text>
          </Pressable>
          {!!voice.error && <Text style={[styles.note, { color: colors.danger }]}>{voice.error}</Text>}
          {!!voice.uri && !voice.recording && (
            <>
              <View style={styles.compareRow}>
                <Pressable accessibilityRole="button" onPress={voice.playMine} style={[styles.compareBtn, voice.playing && styles.compareOn]}>
                  <Text style={[styles.compareText, voice.playing && { color: '#FFFFFF' }]}>{voice.playing ? tr('🔈 Играет…') : tr('▶ Я')}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: voice.playing }}
                  disabled={voice.playing}
                  onPress={() => speak(word.es, { lang: word.lang })}
                  style={[styles.compareBtn, voice.playing && { opacity: 0.35 }]}
                >
                  <Text style={styles.compareText}>{tr('🔊 Ками')}</Text>
                </Pressable>
              </View>
              {!answered && (
                <>
                  <Text style={styles.small}>{tr('Послушай себя и Ками. Похоже?')}</Text>
                  <View style={styles.compareRow}>
                    <View style={{ flex: 1 }}><Button title={tr('Похоже!')} onPress={() => onResult(true)} /></View>
                    <View style={{ flex: 1 }}><Button title={tr('Не очень')} variant="secondary" onPress={() => onResult(false)} /></View>
                  </View>
                </>
              )}
            </>
          )}
        </>
      )}

      {!answered && (
        <Button title={`🔇 ${tr('Не могу говорить сейчас')}`} variant="secondary" onPress={onSkip} />
      )}
    </View>
  );
}

function Options({ options, word, picked, onChoose, show = 'es' }) {
  const answered = picked !== null;
  return (
    <View style={{ gap: 10 }}>
      {options.map((o) => {
        const isRight = answered && o.id === word.id;
        const isWrongPick = answered && o.id === picked && o.id !== word.id;
        const pickedRight = isRight && picked === word.id; // выбрал верно — горит зелёным
        const hint = isRight && !pickedRight; // ошибся — показываем, какой был верный
        const fx = o.id === picked ? (picked === word.id ? 'right' : 'wrong') : null;
        const faded = answered && !isRight && !isWrongPick;
        return (
          <Bounce key={o.id} kind={fx}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: o.id === picked }}
              onPress={() => onChoose(o.id)}
              style={({ pressed }) => [
                styles.option,
                pickedRight && styles.optionRight,
                hint && styles.optionHint,
                isWrongPick && styles.optionWrong,
                faded && { opacity: 0.4 },
                pressed && !answered && styles.optionPressed,
              ]}
            >
              <Text style={[styles.optionText, (pickedRight || isWrongPick) && styles.optionTextOn, hint && styles.optionTextHint]}>
                {o[show]}
              </Text>
              {(pickedRight || hint) && <Text style={[styles.optionMark, hint && { color: colors.green }]}>✓</Text>}
              {isWrongPick && <Text style={styles.optionMark}>✕</Text>}
            </Pressable>
          </Bounce>
        );
      })}
    </View>
  );
}

// «Соедини пары»: испанские слова слева, переводы справа.
// start — сколько урока уже пройдено: шкала продолжает общий прогресс, а не начинается с нуля.
function MatchRound({ start = 0, words, kamiColor, teacher, sfx, onDone, onClose }) {
  const pairs = useMemo(() => shuffle(words).slice(0, 5), [words]);
  const left = useMemo(() => shuffle(pairs), [pairs]);
  const right = useMemo(() => shuffle(pairs), [pairs]);
  const [selected, setSelected] = useState(null);
  const [matched, setMatched] = useState(new Set());
  const [wrong, setWrong] = useState(null);
  const [wrongLeft, setWrongLeft] = useState(null);
  const [just, setJust] = useState(null); // только что найденная пара — горит зелёным
  const [matchLine] = useState(() => kamiSays('match'));

  function pickLeft(id) {
    if (matched.has(id)) return;
    setSelected(id);
    setWrong(null);
    const w = pairs.find((p) => p.id === id);
    speak(w.es, { lang: w.lang });
  }

  function pickRight(id) {
    if (!selected || matched.has(id)) return;
    if (id === selected) {
      const next = new Set(matched);
      next.add(id);
      setMatched(next);
      setSelected(null);
      setWrong(null);
      setJust(id);
      setTimeout(() => setJust((j) => (j === id ? null : j)), 500);
      if (sfx) playSfx('correct');
      if (next.size === pairs.length) setTimeout(onDone, 400);
    } else {
      setWrong(id);
      setWrongLeft(selected);
      if (sfx) playSfx('wrong');
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      <View style={styles.top}>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={tr('Закрыть урок')} style={styles.close}>
          <Text style={styles.closeText}>✕</Text>
        </Pressable>
        <LessonProgress value={start + (1 - start) * (matched.size / pairs.length)} />
      </View>
      <Text style={styles.question}>{tr('Соедини пары')}</Text>
      <Text style={styles.small}>{tr('Нажми на слово, потом на его перевод.')}</Text>
      <View style={styles.matchCols}>
        <View style={styles.matchCol}>
          {left.map((w) => {
            const done = matched.has(w.id);
            return (
              <Pressable
                key={w.id}
                accessibilityRole="button"
                onPress={() => pickLeft(w.id)}
                style={[styles.matchItem, selected === w.id && styles.matchSelected, wrong && wrongLeft === w.id && selected === w.id && styles.matchWrong, done && (just === w.id ? styles.matchJust : styles.matchDone)]}
              >
                <Text style={[styles.matchText, done && styles.matchDoneText, ((done && just === w.id) || (wrong && wrongLeft === w.id && selected === w.id)) && styles.optionTextOn]}>{w.es}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.matchCol}>
          {right.map((w) => {
            const done = matched.has(w.id);
            return (
              <Pressable
                key={w.id}
                accessibilityRole="button"
                onPress={() => pickRight(w.id)}
                style={[styles.matchItem, wrong === w.id && styles.matchWrong, done && (just === w.id ? styles.matchJust : styles.matchDone)]}
              >
                <Text style={[styles.matchText, done && styles.matchDoneText, ((done && just === w.id) || wrong === w.id) && styles.optionTextOn]}>{w.ru}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={styles.kamiRow}>
        <Teacher teacher={teacher} size={56} kamiColor={kamiColor} mood={wrong ? 'worried' : 'happy'} />
        <Text style={styles.kamiText}>{wrong ? tr('¡Uy! Не та пара — попробуй ещё.') : matchLine}</Text>
      </View>
    </ScrollView>
  );
}

let styles;
registerStyles(() => {
  styles = StyleSheet.create({
  muteBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)' },
  muteSheet: { backgroundColor: surf('#FFFFFF'), borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 36, gap: 12, alignItems: 'stretch' },
  muteIcon: { fontSize: 44, textAlign: 'center' },
  muteTitle: { fontSize: 20, fontWeight: '900', color: colors.text, textAlign: 'center' },
  wrap: { padding: 20, gap: 16, flexGrow: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backStep: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center', marginTop: -6 },
  backStepText: { fontSize: 14, fontWeight: '700', color: colors.muted },
  exampleButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: colors.bg, alignSelf: 'flex-start' },
  exampleButtonText: { fontSize: 15, fontWeight: '700', color: colors.greenDark },
  dialogWrap: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 24 },
  dialog: { backgroundColor: colors.card, borderRadius: radius.xl, padding: 20, gap: 12 },
  dialogTitle: { fontSize: 20, fontWeight: '900', color: colors.text },
  dialogText: { fontSize: 15, color: colors.muted, lineHeight: 21 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 20, color: colors.muted },
  counter: { fontSize: 14, fontWeight: '700', color: colors.muted },
  caps: { fontSize: 13, fontWeight: '700', color: colors.muted },
  wordRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  word: { fontSize: 28, fontWeight: '800', color: colors.text, flexShrink: 1 },
  translationBox: { backgroundColor: surf('#FFF4CC'), borderLeftWidth: 5, borderLeftColor: line('#F5B800'), borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14, gap: 2 },
  translationLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8, color: ink('#9A6B00'), textTransform: 'uppercase' },
  translation: { fontSize: 24, fontWeight: '800', color: ink('#1D2939') },
  teacherBox: { backgroundColor: colors.bg, borderRadius: 12, padding: 12, gap: 4 },
  teacherLabel: { fontSize: 13, fontWeight: '700', color: colors.muted },
  teacher: { fontSize: 17, lineHeight: 26, color: colors.text },
  tapRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', rowGap: 6 },
  tapTok: { position: 'relative' },
  dashRow: { flexDirection: 'row', overflow: 'hidden', height: 2, gap: 3, marginTop: 1 },
  dash: { width: 5, height: 2, borderRadius: 1 },
  tapWordOn: { color: colors.greenDark },
  tapPop: { position: 'absolute', bottom: '100%', left: -6, marginBottom: 8, minWidth: 90, maxWidth: 230, backgroundColor: surf('#FFFFFF'), borderRadius: 12, borderWidth: 2, borderColor: colors.border, paddingHorizontal: 12, paddingVertical: 8, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 6 },
  tapPopTr: { fontSize: 16, fontWeight: '800', color: colors.text },
  tapPopTail: { position: 'absolute', bottom: -7, left: 14, width: 12, height: 12, backgroundColor: surf('#FFFFFF'), borderRightWidth: 2, borderBottomWidth: 2, borderColor: colors.border, transform: [{ rotate: '45deg' }] },
  tapHint: { fontSize: 12, color: colors.muted },
  speak: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.greenLight, alignItems: 'center', justifyContent: 'center' },
  speakText: { fontSize: 20 },
  speakPair: { flexDirection: 'row', gap: 8 },
  slots: { minHeight: 64, flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 10, alignItems: 'center', borderBottomWidth: 2, borderColor: line('#C9D0CB') },
  slotsRight: { borderColor: colors.green, borderBottomWidth: 3 },
  slotsWrong: { borderColor: colors.danger, borderBottomWidth: 3 },
  bank: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  tile: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', borderRadius: radius.md, borderWidth: 1.5, borderBottomWidth: 3, borderColor: line('#C9D0CB'), backgroundColor: colors.card },
  tileRight: { backgroundColor: colors.greenBar, borderColor: colors.greenDark },
  tileWrong: { backgroundColor: '#D92D20', borderColor: '#912018' },
  tileUsed: { backgroundColor: surf('#E9ECEA'), borderColor: line('#E9ECEA') },
  tileText: { fontSize: 16, color: colors.text },
  mic: { alignSelf: 'center', minWidth: 200, minHeight: 64, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, borderRadius: 999, backgroundColor: colors.green },
  micOn: { backgroundColor: colors.danger },
  micIcon: { fontSize: 26 },
  micText: { fontSize: 17, fontWeight: '800', color: '#FFFFFF' },
  compareRow: { flexDirection: 'row', gap: 10, justifyContent: 'center' },
  compareOn: { backgroundColor: colors.green },
  compareBtn: { minHeight: 48, minWidth: 110, paddingHorizontal: 16, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  compareText: { fontSize: 16, fontWeight: '700', color: colors.greenDark },
  link: { fontSize: 15, fontWeight: '700', color: colors.muted, textAlign: 'center', paddingVertical: 12 },
  listenRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 },
  bigSpeak: { width: 96, height: 96, borderRadius: 48, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  bigSpeakText: { fontSize: 40 },
  speedGroup: { flexDirection: 'row', borderRadius: 999, borderWidth: 1.5, borderColor: colors.green, overflow: 'hidden' },
  speedBtn: { minWidth: 40, minHeight: 36, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  speedBtnOn: { backgroundColor: colors.green },
  speedText: { fontSize: 14, fontWeight: '800', color: colors.green },
  speedTextOn: { color: '#FFFFFF' },
  fixTag: { alignSelf: 'flex-start', fontSize: 14, fontWeight: '800', color: ink('#B4501E'), backgroundColor: surf('#FDEBDD'), borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, overflow: 'hidden' },
  leagueBox: { alignSelf: 'stretch', backgroundColor: surf('#FFF6DB'), borderRadius: radius.lg, paddingVertical: 10, paddingHorizontal: 14, gap: 2, alignItems: 'center' },
  leagueTotal: { fontSize: 17, fontWeight: '900', color: ink('#8A5A00') },
  leagueLine: { fontSize: 13, color: ink('#8A6A2A') },
  question: { fontSize: 18, fontWeight: '700', color: colors.text },
  promptBox: { backgroundColor: surf('#FFFFFF'), borderRadius: radius.lg, borderWidth: 2, borderColor: colors.border, paddingHorizontal: 16, paddingTop: 22, paddingBottom: 14 },
  prompt: { fontSize: 22, fontWeight: '800', color: colors.text },
  option: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, borderRadius: radius.md, borderWidth: 2, borderBottomWidth: 4, borderColor: line('#D0D5DD'), backgroundColor: colors.card },
  optionPressed: { borderBottomWidth: 2, transform: [{ translateY: 2 }] },
  optionRight: { backgroundColor: colors.greenBar, borderColor: colors.greenDark },
  optionHint: { backgroundColor: colors.greenLight, borderColor: colors.green },
  optionWrong: { backgroundColor: '#D92D20', borderColor: '#912018' },
  optionText: { fontSize: 17, color: colors.text, flexShrink: 1 },
  optionTextOn: { color: '#FFFFFF', fontWeight: '800' },
  optionTextHint: { color: colors.greenDark, fontWeight: '800' },
  optionMark: { fontSize: 20, fontWeight: '900', color: '#FFFFFF', marginLeft: 8 },
  inputAlmost: { borderColor: line('#F79009'), borderWidth: 3, backgroundColor: surf('#FFFAEB') },
  inputRight: { borderColor: colors.green, borderWidth: 3, backgroundColor: colors.greenLight, color: colors.greenDark, fontWeight: '800' },
  inputWrong: { borderColor: colors.danger, borderWidth: 3, backgroundColor: colors.dangerLight, color: colors.danger, fontWeight: '800', textDecorationLine: 'line-through' },
  input: { minHeight: 52, borderWidth: 2, borderColor: line('#C9D0CB'), borderRadius: radius.md, paddingHorizontal: 14, fontSize: 18, backgroundColor: colors.card, color: colors.text },
  note: { fontSize: 14, fontWeight: '700', color: colors.greenDark },
  resumeBar: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.md, backgroundColor: colors.greenLight },
  spokenOn: { color: colors.green },
  spokenWait: { color: '#9AA49F' },
  small: { fontSize: 13, color: colors.muted },
  stats: { flexDirection: 'row', gap: 8, alignSelf: 'stretch' },
  stat: { flex: 1, borderWidth: 2, borderRadius: 14, overflow: 'hidden', alignItems: 'center', backgroundColor: colors.card },
  statHead: { alignSelf: 'stretch', textAlign: 'center', paddingVertical: 4, fontSize: 10, fontWeight: '900', letterSpacing: 0.6, color: '#FFFFFF' },
  statValue: { fontSize: 22, fontWeight: '900', color: colors.text, paddingVertical: 8 },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  kamiRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  notaCard: { alignItems: 'center', gap: 2, padding: 16, borderRadius: radius.lg, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignSelf: 'stretch' },
  notaValue: { fontSize: 44, fontWeight: '800', color: colors.text },
  notaLabel: { fontSize: 16, fontWeight: '800', color: colors.greenDark, textTransform: 'uppercase', letterSpacing: 1 },
  chestGift: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, borderWidth: 2, borderColor: line('#D9A92B'), backgroundColor: surf('#FFFBEB') },
  chestTitle: { fontSize: 18, fontWeight: '800', color: ink('#7A5200') },
  capsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  helloRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  helloBubble: { flex: 1, backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 12, gap: 2 },
  teacherName: { fontSize: 13, fontWeight: '800', color: colors.muted },
  kamiText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.text },
  h1: { fontSize: 24, fontWeight: '800', color: colors.text },
  mutedCenter: { fontSize: 15, color: colors.muted, textAlign: 'center' },
  earned: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: surf('#FBF1D6'), paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999 },
  earnedText: { fontSize: 18, fontWeight: '800', color: ink('#7A5200') },
  matchCols: { flexDirection: 'row', gap: 10 },
  matchCol: { flex: 1, gap: 10 },
  matchItem: { minHeight: 56, justifyContent: 'center', paddingHorizontal: 10, borderRadius: radius.md, borderWidth: 2, borderBottomWidth: 4, borderColor: line('#D0D5DD'), backgroundColor: colors.card },
  matchSelected: { borderWidth: 2, borderColor: '#1570EF', backgroundColor: surf('#EFF8FF') },
  matchWrong: { borderWidth: 2, borderColor: '#912018', backgroundColor: '#D92D20' },
  matchJust: { borderWidth: 2, borderColor: colors.greenDark, backgroundColor: colors.greenBar },
  matchDone: { opacity: 0.35, borderColor: colors.green },
  matchText: { fontSize: 15, color: colors.text },
  matchDoneText: { color: colors.greenDark },
});
});
