// Главная: серия, монеты, цель дня и подготовка к следующему учебному дню по расписанию.
import { Quests } from './LeagueScreen';
import { fmtCoins } from '../components/CoinBalance';
import { useState } from 'react';
import { ScrollView, View, Text, Pressable, RefreshControl, StyleSheet, Modal } from 'react-native';
import Kami from '../components/Kami';
import FactCard from '../components/FactCard';
import Chest from '../components/Chest';
import { milestones, claimableStreak, streakReward, rewardText } from '../components/Rewards';
import { fmtDate, nextGrade, todayCodes } from '../data/holidays';
import UserAvatar from '../components/UserAvatar';
import Teacher from '../components/Teacher';
import { teacherFor, TEACHERS } from '../data/teachers';
import { daysUntil, whenText } from '../lib/exams';
import { greeting, kamiSays, kamiFact } from '../data/kami';
import { Flame, Coin, Snowflake } from '../components/icons';
import { Button, Card, ProgressBar } from '../components/ui';
import { colors, radius, ink, line, registerStyles, surf } from '../theme';
import { learnedCount, nextSchoolDay, subjectByCode, plural } from '../data/content';
import { tr } from '../i18n';
import DayPath from '../components/DayPath';
import { upcomingSchoolDays } from '../lib/dayPath';

const DAY_LETTERS = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

export default function HomeScreen({
  savedLessons,
  topics, student, kamiColor, learned, streakInfo, wordsToday, goalBanner, schedule,
  onStartTopic, onOpenTask, onOpenSchedule, onOpenChest, exams = [], examsDone = {}, onOpenExams, onStartExam, newCheers = [], cheerLabels = {}, onOpenFriends, refreshing, onRefresh,
  rewards, onOpenStreakRewards, onOpenDaily, onStartHoliday, onOpenClassroom, onOpenLeague, league,
  currentTopics, onOpenTopics, onOpenCurrentTopics, dueCount, onStartReview,
  dayPath, holidays = [], scenery = 'meadow', onOpenYearReview, level, quests, onClaimQuest, onOpenPlus, plusNag, onHidePlusNag, onBuyPlus,
}) {
  const [levelOpen, setLevelOpen] = useState(false);
  const next = nextSchoolDay();
  const codes = schedule[next.weekday] || [];
  const hasSchedule = Object.values(schedule).some((d) => d.length);
  const goal = student.daily_goal || 10;
  const goalDone = wordsToday >= goal;

  // Уникальные предметы следующего дня в порядке уроков.
  const subjects = [...new Set(codes)];
  const topicsFor = (code) => topics.filter((t) => t.subjectCode === code);
  const allCodes = [...new Set(topics.map((t) => t.subjectCode))];
  const shownCodes = hasSchedule ? subjects : allCodes;

  // Текущая тема предмета: выбранная учеником, иначе первая невыученная по программе.
  const currentFor = (code) => {
    const list = topicsFor(code);
    return (
      list.find((t) => t.id === currentTopics?.[code]) ||
      list.find((t) => learnedCount(t, learned) < t.words.length) ||
      list[list.length - 1]
    );
  };
  const shownTopics = shownCodes.map(currentFor).filter(Boolean);
  // Ближайшие учебные дни для пути: только дни, где есть предметы с темами.
  const pathDays = upcomingSchoolDays(6, holidays)
    .map((d) => ({ ...d, codes: [...new Set(schedule[d.weekday] || [])].filter((c) => currentFor(c)) }))
    .filter((d) => d.codes.length > 0)
    .slice(0, 5);
  const firstUnfinished = shownTopics.find((t) => learnedCount(t, learned) < t.words.length) || shownTopics[0];

  // Основная реплика зависит от ситуации, а по нажатию Ками рассказывает факт о себе или Испании.
  const [hello] = useState(() => greeting());
  const [tapLine, setTapLine] = useState(null);
  let bubble;
  let mood = hello.mood;
  if (!hasSchedule) bubble = tr('{0} Заполни расписание, и я буду готовить тебя к нужным урокам.', hello.text);
  else if (!subjects.length) bubble = kamiSays('emptyDay');
  else bubble = tr('{0}: {1}. Подготовимся?', next.label, subjects.map((c) => subjectByCode(c).es).join(', '));
  if (hasSchedule && !streakInfo.today_done && streakInfo.streak > 0 && !streakInfo.weekend) mood = 'worried';
  if (streakInfo.today_done) mood = 'excited';
  const [riskLine] = useState(() => kamiSays('streakRisk'));
  const [doneLine] = useState(() => kamiSays('streakDone'));
  const holiday = streakInfo.holiday;
  const resting = holiday && holiday.mode !== 'back_to_school'; // идут каникулы (не последние выходные)
  if (resting) {
    mood = streakInfo.today_done ? 'excited' : hello.mood;
    bubble = streakInfo.today_done
      ? tr('Огонёк на сегодня спасён. Отдыхай, ¡disfruta!')
      : tr('Каникулы! Одно слово повторения — и огонёк цел.');
  } else if (hasSchedule && streakInfo.streak > 0) {
    const risk = streakInfo.weekend ? tr('Выходные! Один урок до воскресенья — и огонёк цел.') : riskLine;
    bubble = `${streakInfo.today_done ? doneLine : risk} ${bubble}`;
  } else if (hasSchedule) {
    bubble = `${hello.text} ${bubble}`;
  }

  // ----- Карточки-«напоминалки»: над уроком показываем не больше двух самых срочных, остальное — ниже. -----
  const examNext = exams.find((e) => daysUntil(e.exam_date) >= 0);
  const examSoon = examNext && daysUntil(examNext.exam_date) <= 3;
  const streakReady = rewards ? claimableStreak(streakInfo.streak, rewards.streak_claimed).length > 0 : false;
  const promos = [
    (student.chests_lesson > 0 || student.chests_skin > 0) && 'chest',
    rewards && !rewards.daily.claimed_today && onOpenDaily && 'daily',
    streakReady && onOpenStreakRewards && 'streakReward',
    onOpenLeague && league?.enabled && !!league.last_week?.reward && 'league',
    examSoon && 'exam',
    newCheers.length > 0 && 'cheer',
    dueCount > 0 && 'review',
    hasSchedule && onOpenCurrentTopics && shownCodes.length > 0 && !shownCodes.some((c) => currentTopics?.[c]) && 'topics',
  ].filter(Boolean);
  const top = promos.slice(0, 2);
  const rest = promos.slice(2);

  // Урок на сегодня — следующий непройденный урок на «Пути по дням»: пройденный урок больше не предлагаем.
  // Все уроки на ближайшие дни пройдены — карточка «Всё пройдено!» (можно повторить слова).
  let pathNext = null;
  for (const day of pathDays) {
    const done = (dayPath || {})[day.date] || [];
    const code = day.codes.find((c) => !done.includes(c));
    if (code) { pathNext = { day, code, index: day.codes.indexOf(code) }; break; }
  }
  const pathAllDone = pathDays.length > 0 && !pathNext;
  const heroTopic = pathDays.length ? (pathNext ? currentFor(pathNext.code) : null) : firstUnfinished;
  const heroLabel = pathNext && pathNext.day !== pathDays[0]
    ? tr('Можно заниматься на {0}', pathNext.day.onLabel)
    : streakInfo.today_done ? tr('Следующий урок на {0}', pathNext ? pathNext.day.onLabel : tr('завтра')) : tr('Урок на сегодня');
  const heroLeft = heroTopic ? heroTopic.words.length - learnedCount(heroTopic, learned) : 0;
  const heroWords = heroTopic ? Math.min(6, heroLeft || 6) : 0;
  const heroMinutes = Math.max(2, Math.round(heroWords * 0.8));
  const heroSaved = heroTopic && savedLessons?.[heroTopic.id];

  const promo = (key) => {
    switch (key) {
      case 'chest': return (
        <Pressable
          accessibilityRole="button"
          onPress={() => onOpenChest(student.chests_lesson > 0 ? 'lesson' : 'skin')}
          style={styles.chestCard}
        >
          <Chest type={student.chests_lesson > 0 ? 'lesson' : 'skin'} size={56} />
          <View style={{ flex: 1 }}>
            <Text style={styles.chestTitle}>
              {student.chests_lesson > 0 ? tr('Сундуки за уроки: {0}', student.chests_lesson) : tr('Сундуки со скинами: {0}', student.chests_skin)}
            </Text>
            <Text style={styles.small}>{tr('Нажми, чтобы открыть')}</Text>
          </View>
          <Text style={styles.chestArrow}>›</Text>
        </Pressable>
      );
      case 'daily': return (
        <Pressable accessibilityRole="button" onPress={onOpenDaily} style={styles.dailyCard}>
          <Coin size={36} />
          <View style={{ flex: 1 }}>
            <Text style={styles.chestTitle}>{tr('Ежедневная награда ждёт!')}</Text>
            <Text style={styles.small}>{tr('День {0} из 7 · нажми, чтобы забрать', rewards.daily.day)}</Text>
          </View>
          <Text style={styles.chestArrow}>›</Text>
        </Pressable>
      );
      case 'streakReward': return (() => {
        const ready = claimableStreak(streakInfo.streak, rewards.streak_claimed);
        const next = milestones(streakInfo.streak).find((d) => d > streakInfo.streak);
        const prev = [0, ...milestones(streakInfo.streak)].filter((d) => d <= streakInfo.streak).pop();
        const r = next && streakReward(next);
        return (
          <Pressable accessibilityRole="button" onPress={onOpenStreakRewards} style={[styles.streakReward, ready.length > 0 && styles.streakRewardReady]}>
            <Flame size={30} />
            <View style={{ flex: 1, gap: 4 }}>
              {ready.length > 0 ? (
                <>
                  <Text style={styles.chestTitle}>{tr('Награда за {0} {1} серии!', ready[0], plural(ready[0], tr('день'), tr('дня'), tr('дней')))}</Text>
                  <Text style={styles.small}>{tr('Нажми, чтобы забрать')}</Text>
                </>
              ) : r ? (
                <>
                  <Text style={styles.chestTitle}>{tr('Награда за {0} {1}', next, plural(next, tr('день'), tr('дня'), tr('дней')))}</Text>
                  <Text style={styles.small} numberOfLines={1}>{r.item ? tr('эксклюзивная вещь') + ' + ' : ''}{rewardText(r)}</Text>
                  <ProgressBar value={(streakInfo.streak - prev) / (next - prev)} />
                </>
              ) : null}
            </View>
            <Text style={styles.chestArrow}>›</Text>
          </Pressable>
        );
      })();
      case 'league': return (() => {
        const me = (league.table || []).findIndex((r) => r.me);
        const prize = league.last_week?.reward;
        return (
          <Pressable accessibilityRole="button" onPress={onOpenLeague} style={[styles.extraCard, styles.leagueCard]}>
            <Text style={styles.extraIcon}>{prize ? '🎁' : '🏆'}</Text>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.chestTitle}>{prize ? tr('Награда лиги ждёт!') : tr('Лига друзей')}</Text>
              <Text style={styles.small}>
                {(league.table || []).length > 1
                  ? tr('Ты на {0}-м месте из {1} на этой неделе', me + 1, league.table.length)
                  : tr('Соревнуйся с друзьями каждую неделю')}
              </Text>
            </View>
            <Text style={styles.chestArrow}>›</Text>
          </Pressable>
        );
      })();
      case 'exam': return (() => {
        const next = examNext;
        if (!next) return null;
        const days = daysUntil(next.exam_date);
        const done = examsDone[next.id];
        const task = days === 0 ? tr('Быстрое повторение') : days === 1 ? tr('Пробная контрольная') : tr('Подготовка: 10 слов');
        return (
          <View style={styles.examCard}>
            <View style={styles.examHead}>
              <Teacher teacher={teacherFor(next.subject_code)} size={44} kamiColor={kamiColor} />
              <View style={{ flex: 1 }}>
                <Text style={styles.examTitle}>📝 {subjectByCode(next.subject_code).es} — {whenText(days)}</Text>
                <Text style={styles.small}>
                  {days === 0 ? tr('¡Suerte! Ты готовился — всё получится.') : done ? tr('На сегодня готово ✓ Завтра продолжим.') : tr('Сегодня: {0}', task.toLowerCase())}
                </Text>
              </View>
            </View>
            {!done && <Button title={task} onPress={() => onStartExam(next)} />}
            <Text style={styles.link} onPress={onOpenExams} accessibilityRole="button">{tr('Все контрольные')}</Text>
          </View>
        );
      })();
      case 'cheer': return (
        <Pressable accessibilityRole="button" onPress={onOpenFriends} style={styles.cheerCard}>
          <UserAvatar value={newCheers[0].avatar} size={44} />
          <View style={{ flex: 1 }}>
            <Text style={styles.cheerTitle}>{newCheers[0].from}: {cheerLabels[newCheers[0].cheer]}</Text>
            <Text style={styles.small}>{tr('{0}Нажми, чтобы ответить', newCheers.length > 1 ? tr('И ещё {0} от друзей · ', newCheers.length - 1) : '')}</Text>
          </View>
        </Pressable>
      );
      case 'review': return (
        <Card style={styles.review}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.reviewTitle}>{tr('Повторение: {0} {1}', dueCount, plural(dueCount, tr('слово'), tr('слова'), tr('слов')))}</Text>
            <Text style={styles.small}>{tr('Слова, которые пора освежить, чтобы не забылись.')}</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={onStartReview} style={styles.reviewButton}>
            <Text style={styles.reviewButtonText}>{tr('Повторить')}</Text>
          </Pressable>
        </Card>
      );
      case 'topics': return (
        <Pressable accessibilityRole="button" onPress={() => onOpenCurrentTopics()} style={styles.topicsBanner}>
          <Text style={styles.extraIcon}>📚</Text>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.chestTitle}>{tr('Какие темы сейчас в классе?')}</Text>
            <Text style={styles.small}>{tr('У каждой школы своя программа. Отметь темы — и я буду готовить именно к ним.')}</Text>
          </View>
          <Text style={styles.chestArrow}>›</Text>
        </Pressable>
      );
      default: return null;
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.wrap}
      refreshControl={<RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.green} />}
    >
      {!!plusNag && (
        <View style={styles.nag} accessibilityRole="summary">
          <View style={styles.nagTop}>
            <Text style={styles.nagTitle} numberOfLines={2}>✨ {plusNag.free ? tr('Ками Плюс сейчас бесплатно, но подписка не оформлена') : tr('Ками Плюс не подключён')}</Text>
            <Pressable onPress={onHidePlusNag} accessibilityRole="button" accessibilityLabel={tr('Закрыть')} hitSlop={10} style={styles.nagClose}>
              <Text style={styles.nagCloseText}>✕</Text>
            </Pressable>
          </View>
          <View style={styles.nagBtns}>
            <Pressable onPress={onOpenPlus} accessibilityRole="button" style={[styles.nagBtn, styles.nagBtnGhost]}>
              <Text style={styles.nagBtnGhostText}>{tr('Подробнее')}</Text>
            </Pressable>
            <Pressable onPress={onBuyPlus} accessibilityRole="button" style={styles.nagBtn}>
              <Text style={styles.nagBtnText}>{tr('Оформить')}</Text>
            </Pressable>
          </View>
        </View>
      )}
      <View style={styles.header}>
        <Text style={styles.hello} numberOfLines={1}>Hola, {student.nickname}!</Text>
        <View style={styles.chips}>
          {/* Огонёк серый, пока сегодня не пройден урок; загорается после урока. */}
          <View
            style={[styles.chip, { backgroundColor: streakInfo.today_done ? colors.orangeLight : '#EEF0F2' }]}
            accessibilityLabel={streakInfo.today_done ? tr('Серия {0} дней, сегодня урок пройден', streakInfo.streak) : tr('Серия {0} дней, сегодня урока ещё не было', streakInfo.streak)}
          >
            <Flame size={16} color={streakInfo.today_done ? '#E8833A' : '#A3ABB5'} />
            <Text style={[styles.chipText, { color: streakInfo.today_done ? colors.orangeText : '#6B7480' }]}>{streakInfo.streak}</Text>
          </View>
          {!!level && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tr('Уровень знаний {0}', level.level)}
              onPress={() => setLevelOpen(true)}
              hitSlop={6}
              style={[styles.chip, { backgroundColor: surf('#E3ECFD') }]}
            >
              <Text style={{ fontSize: 15 }}>🎓</Text>
              <Text style={[styles.chipText, { color: ink('#2A5DC4') }]}>{level.level}</Text>
            </Pressable>
          )}
          <View style={[styles.chip, { backgroundColor: surf('#FBF1D6') }]}>
            <Coin size={16} />
            <Text style={[styles.chipText, { color: ink('#7A5200') }]}>{fmtCoins(student.coins)}</Text>
          </View>
        </View>
      </View>

      {!!goalBanner && (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>{goalBanner}</Text>
        </View>
      )}

      <Card style={{ gap: 12 }}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>
            {streakInfo.streak > 0
              ? tr('{0} {1} подряд', streakInfo.streak, plural(streakInfo.streak, tr('день'), tr('дня'), tr('дней')))
              : tr('Начни серию сегодня')}
          </Text>
          {streakInfo.freezes > 0 && (
            <View style={styles.freezeChip}>
              <Snowflake size={14} />
              <Text style={styles.freezeText}>{streakInfo.freezes}</Text>
            </View>
          )}
        </View>
        <View style={styles.week}>
          {streakInfo.week.map((d, i) => {
            const date = new Date(d.day + 'T12:00:00');
            const isToday = i === streakInfo.week.length - 1;
            return (
              <View key={d.day} style={styles.dayCol}>
                <Text style={[styles.dayLetter, isToday && { color: colors.text, fontWeight: '700' }]}>
                  {tr(DAY_LETTERS[date.getDay()])}
                </Text>
                <View
                  style={[
                    styles.dayDot,
                    d.status === 'done' && styles.dayDone,
                    d.status === 'frozen' && styles.dayFrozen,
                    d.status === 'covered' && styles.dayCovered,
                    isToday && d.status === 'none' && styles.dayToday,
                  ]}
                >
                  {d.status === 'done' && <Flame size={14} color="#FFFFFF" />}
                  {d.status === 'frozen' && <Snowflake size={12} color="#FFFFFF" />}
                  {d.status === 'covered' && <Flame size={14} color={colors.orange} />}
                </View>
              </View>
            );
          })}
        </View>
        {!streakInfo.today_done && (
          <Text style={styles.hint}>
            {streakInfo.need === 'word'
              ? (streakInfo.weekend
                ? tr('Каникулы: хватит повторить одно слово до конца воскресенья.')
                : tr('Каникулы: повтори хотя бы одно слово, чтобы огонёк не погас.'))
              : streakInfo.weekend
                ? tr('Выходные: хватит одного урока до конца воскресенья — и серия продлится на все три дня.')
                : tr('Пройди сегодня хотя бы один урок до конца, чтобы продлить серию.')}
          </Text>
        )}
        {streakInfo.today_done && (
          <Text style={styles.hintDone}>
            {streakInfo.need === 'word'
              ? tr('Огонёк спасён! Хороших каникул.')
              : streakInfo.weekend ? tr('Выходные закрыты! Отдыхай — следующий урок в понедельник.') : tr('Серия на сегодня продлена!')}
          </Text>
        )}
        {!!streakInfo.used_freezes && (
          <Text style={styles.small}>{tr('Заморозка спасла твою серию: {0} {1}.', streakInfo.used_freezes, plural(streakInfo.used_freezes, tr('день'), tr('дня'), tr('дней')))}</Text>
        )}
        <View style={{ gap: 6 }}>
          <View style={styles.rowBetween}>
            <Text style={styles.muted}>{tr('Цель дня')}</Text>
            <Text style={[styles.muted, goalDone && { color: colors.green, fontWeight: '700' }]}>
              {goalDone ? tr('выполнена') : tr('{0} из {1} слов', wordsToday, goal)}
            </Text>
          </View>
          <ProgressBar value={wordsToday / goal} />
        </View>
      </Card>
      {holiday && !resting && (
        (() => {
        const until = fmtDate(holiday.end).slice(0, 5);
        const subjectsToday = todayCodes(schedule).map((c) => subjectByCode(c).es).join(', ');
        const card = {
          review: { icon: '🎄', title: tr('Каникулы до {0}!', until), text: tr('Отдыхай! Чтобы огонёк не погас, хватит повторить одно слово в день.'), button: tr('Повторить') },
          summer_review: { icon: '☀️', title: tr('Летнее повторение'), text: subjectsToday ? tr('По расписанию сегодня: {0}. Хватит одного слова, чтобы огонёк не погас.', subjectsToday) : tr('Повторяем всё, что было за год. Хватит одного слова, чтобы огонёк не погас.'), button: tr('Повторить') },
          summer_prep: { icon: '🎒', title: nextGrade(student.grade) ? tr('Скоро {0}!', nextGrade(student.grade)) : tr('Скоро в школу!'), text: tr('Готовимся к новому классу: первые слова по сегодняшним предметам.'), button: tr('Начать') },
          back_to_school: { icon: '🏫', title: tr('Каникулы заканчиваются!'), text: tr('В понедельник снова в школу. Пройди один урок к понедельнику — и огонёк продлится на все выходные.'), button: null },
        }[holiday.mode];
        if (!card) return null;
        return (
          <View style={styles.holidayCard}>
            <Text style={styles.holidayIcon}>{card.icon}</Text>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.chestTitle}>{card.title}</Text>
              <Text style={styles.small}>{card.text}</Text>
            </View>
            {card.button && onStartHoliday && (
              <Pressable accessibilityRole="button" onPress={onStartHoliday} style={styles.reviewButton}>
                <Text style={styles.reviewButtonText}>{card.button}</Text>
              </Pressable>
            )}
          </View>
        );
      })()
      )}
      {/* Главное действие — сразу под серией. */}
      {!hasSchedule ? (
        <View style={styles.hero}>
          <Text style={styles.heroLabel}>{tr('Шаг 1 из 2')}</Text>
          <Text style={styles.heroTitle}>📅 {tr('Чтобы начать учиться, заполни расписание')}</Text>
          <Text style={styles.heroText}>{tr('Отметь, какие уроки у тебя в каждый день недели — это займёт минуту. Потом Ками будет готовить тебя к завтрашним предметам.')}</Text>
          <Button title={tr('Заполнить расписание')} onPress={onOpenSchedule} />
        </View>
      ) : resting ? (
        (() => {
        const until = fmtDate(holiday.end).slice(0, 5);
        const subjectsToday = todayCodes(schedule).map((c) => subjectByCode(c).es).join(', ');
        const card = {
          review: { icon: '🎄', title: tr('Каникулы до {0}!', until), text: tr('Отдыхай! Чтобы огонёк не погас, хватит повторить одно слово в день.'), button: tr('Повторить') },
          summer_review: { icon: '☀️', title: tr('Летнее повторение'), text: subjectsToday ? tr('По расписанию сегодня: {0}. Хватит одного слова, чтобы огонёк не погас.', subjectsToday) : tr('Повторяем всё, что было за год. Хватит одного слова, чтобы огонёк не погас.'), button: tr('Повторить') },
          summer_prep: { icon: '🎒', title: nextGrade(student.grade) ? tr('Скоро {0}!', nextGrade(student.grade)) : tr('Скоро в школу!'), text: tr('Готовимся к новому классу: первые слова по сегодняшним предметам.'), button: tr('Начать') },
          back_to_school: { icon: '🏫', title: tr('Каникулы заканчиваются!'), text: tr('В понедельник снова в школу. Пройди один урок к понедельнику — и огонёк продлится на все выходные.'), button: null },
        }[holiday.mode];
        if (!card) return null;
        return (
          <View style={styles.holidayCard}>
            <Text style={styles.holidayIcon}>{card.icon}</Text>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.chestTitle}>{card.title}</Text>
              <Text style={styles.small}>{card.text}</Text>
            </View>
            {card.button && onStartHoliday && (
              <Pressable accessibilityRole="button" onPress={onStartHoliday} style={styles.reviewButton}>
                <Text style={styles.reviewButtonText}>{card.button}</Text>
              </Pressable>
            )}
          </View>
        );
      })()
      ) : heroTopic ? (
        <Pressable accessibilityRole="button" onPress={() => onStartTopic(heroTopic.id)} style={styles.hero}>
          <Text style={styles.heroLabel}>{heroLabel}</Text>
          <Text style={styles.heroTitle} numberOfLines={2}>{subjectByCode(heroTopic.subjectCode).es}: {heroTopic.title}</Text>
          <Text style={styles.heroText}>
            {tr('{0} {1} · ~{2} мин', heroWords, plural(heroWords, tr('слово'), tr('слова'), tr('слов')), heroMinutes)}
          </Text>
          {!!pathNext && pathNext.day.codes.length > 1 && (
            <Text style={styles.heroText}>{tr('Урок {0} из {1} на {2}', pathNext.index + 1, pathNext.day.codes.length, pathNext.day.onLabel)}</Text>
          )}
          <Button title={heroSaved ? tr('Продолжить урок') : tr('Начать урок')} onPress={() => onStartTopic(heroTopic.id)} />
        </Pressable>
      ) : pathAllDone ? (
        <View style={styles.hero}>
          <Text style={styles.heroLabel}>{tr('Готово!')}</Text>
          <Text style={styles.heroTitle}>🎉 {tr('Все уроки на ближайшие дни пройдены')}</Text>
          <Text style={styles.heroText}>{tr('Ты готов к школе на {0} дней вперёд. Можно повторить слова или отдохнуть.', pathDays.length)}</Text>
          {dueCount > 0 && onStartReview && <Button title={tr('Повторить слова')} onPress={onStartReview} />}
        </View>
      ) : subjects.length === 0 ? (
        <View style={styles.hero}>
          <Text style={styles.heroTitle}>📅 {tr('{0} в расписании нет уроков', next.label)}</Text>
          <Text style={styles.heroText}>{tr('Чтобы Ками подготовил тебя к этому дню, добавь его уроки в расписание.')}</Text>
          <Button title={tr('Добавить уроки')} onPress={onOpenSchedule} />
        </View>
      ) : null}

      {top.map((k) => <View key={k}>{promo(k)}</View>)}

      {/* Итоги года (1 декабря – 31 января): открыть можно сколько угодно раз. */}
      {!!onOpenYearReview && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr('Итоги {0} года', yearOf())}
          onPress={onOpenYearReview}
          style={({ pressed }) => [yrStyles.card, pressed && { transform: [{ scale: 0.98 }] }]}
        >
          <Kami size={64} color={kamiColor} mood="excited" />
          <View style={{ flex: 1 }}>
            <Text style={yrStyles.title}>{tr('🎉 Итоги {0} года', yearOf())}</Text>
            <Text style={yrStyles.text}>{tr('Уроки, минуты, серия и слова за год')}</Text>
          </View>
          <Text style={yrStyles.go}>›</Text>
        </Pressable>
      )}

      {/* Путь по дням (как в Duolingo): завтра, послезавтра и дальше — день открывается после предыдущего. */}
      {hasSchedule && !resting && pathDays.length > 0 && (
        <>
          <Text style={styles.h2}>{tr('Путь по дням')}</Text>
          <DayPath
            days={pathDays}
            doneMap={dayPath || {}}
            currentFor={currentFor}
            learned={learned}
            savedLessons={savedLessons}
            scenery={scenery}
            kamiColor={kamiColor}
            onStart={onStartTopic}
            onOpenTopics={onOpenCurrentTopics}
          />
        </>
      )}

      {/* Задания дня — здесь, на главной, чтобы их было видно сразу */}
      <Quests quests={quests} onClaim={onClaimQuest} />

      {!hasSchedule && shownCodes.length > 0 && (
        <>
          <Text style={styles.h2}>{tr('Темы')}</Text>
          {shownTopics.map((t) => (
            <Pressable key={t.id} accessibilityRole="button" onPress={() => onStartTopic(t.id)} style={styles.subjectCard}>
              <View style={styles.subjectRow}>
                <Teacher teacher={teacherFor(t.subjectCode)} size={36} kamiColor={kamiColor} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.subject}>{subjectByCode(t.subjectCode).es}</Text>
                  <Text style={styles.small} numberOfLines={1}>{t.title}</Text>
                </View>
                <Text style={styles.subjectGo}>{tr('Учить')} ›</Text>
              </View>
            </Pressable>
          ))}
        </>
      )}

      {/* Ниже — всё остальное: спокойно, без спешки. */}
      {rest.map((k) => <View key={k}>{promo(k)}</View>)}

      <View style={styles.kamiRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr('Нажми на Ками — он что-нибудь расскажет')}
          onPress={() => setTapLine(kamiFact())}
        >
          <Kami size={88} color={kamiColor} mood={tapLine ? 'excited' : mood} />
        </Pressable>
        <Pressable style={styles.bubble} onPress={() => setTapLine(kamiFact())} accessibilityRole="button">
          <Text style={styles.bubbleText}>{tapLine || bubble}</Text>
          <Text style={styles.bubbleHint}>{tapLine ? tr('Нажми ещё — расскажу другое') : tr('Нажми на меня!')}</Text>
        </Pressable>
      </View>
      {onOpenClassroom && (
        <Pressable accessibilityRole="button" onPress={onOpenClassroom} style={styles.extraCard}>
          <Text style={styles.extraIcon}>🏫</Text>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.chestTitle}>{tr('Фразы для школы')}</Text>
            <Text style={styles.small}>{tr('«Можно выйти?», «Что задали?» — самое нужное на уроке и перемене')}</Text>
          </View>
          <Text style={styles.chestArrow}>›</Text>
        </Pressable>
      )}
      {!streakReady && rewards && onOpenStreakRewards && (() => {
        const ready = claimableStreak(streakInfo.streak, rewards.streak_claimed);
        const next = milestones(streakInfo.streak).find((d) => d > streakInfo.streak);
        const prev = [0, ...milestones(streakInfo.streak)].filter((d) => d <= streakInfo.streak).pop();
        const r = next && streakReward(next);
        return (
          <Pressable accessibilityRole="button" onPress={onOpenStreakRewards} style={[styles.streakReward, ready.length > 0 && styles.streakRewardReady]}>
            <Flame size={30} />
            <View style={{ flex: 1, gap: 4 }}>
              {ready.length > 0 ? (
                <>
                  <Text style={styles.chestTitle}>{tr('Награда за {0} {1} серии!', ready[0], plural(ready[0], tr('день'), tr('дня'), tr('дней')))}</Text>
                  <Text style={styles.small}>{tr('Нажми, чтобы забрать')}</Text>
                </>
              ) : r ? (
                <>
                  <Text style={styles.chestTitle}>{tr('Награда за {0} {1}', next, plural(next, tr('день'), tr('дня'), tr('дней')))}</Text>
                  <Text style={styles.small} numberOfLines={1}>{r.item ? tr('эксклюзивная вещь') + ' + ' : ''}{rewardText(r)}</Text>
                  <ProgressBar value={(streakInfo.streak - prev) / (next - prev)} />
                </>
              ) : null}
            </View>
            <Text style={styles.chestArrow}>›</Text>
          </Pressable>
        );
      })()}

      {examNext && !examSoon && (() => {
        const next = examNext;
        if (!next) return null;
        const days = daysUntil(next.exam_date);
        const done = examsDone[next.id];
        const task = days === 0 ? tr('Быстрое повторение') : days === 1 ? tr('Пробная контрольная') : tr('Подготовка: 10 слов');
        return (
          <View style={styles.examCard}>
            <View style={styles.examHead}>
              <Teacher teacher={teacherFor(next.subject_code)} size={44} kamiColor={kamiColor} />
              <View style={{ flex: 1 }}>
                <Text style={styles.examTitle}>📝 {subjectByCode(next.subject_code).es} — {whenText(days)}</Text>
                <Text style={styles.small}>
                  {days === 0 ? tr('¡Suerte! Ты готовился — всё получится.') : done ? tr('На сегодня готово ✓ Завтра продолжим.') : tr('Сегодня: {0}', task.toLowerCase())}
                </Text>
              </View>
            </View>
            {!done && <Button title={task} onPress={() => onStartExam(next)} />}
            <Text style={styles.link} onPress={onOpenExams} accessibilityRole="button">{tr('Все контрольные')}</Text>
          </View>
        );
      })()}
      {!exams.some((e) => daysUntil(e.exam_date) >= 0) && (
        <Text style={styles.link} onPress={onOpenExams} accessibilityRole="button">{tr('📝 Скоро контрольная? Подготовимся вместе')}</Text>
      )}
      {!!onOpenTask && <Button title={tr('Разобрать задание')} variant="secondary" onPress={onOpenTask} />}

      <FactCard kamiColor={kamiColor} />
      {!!onOpenPlus && (
        <Pressable accessibilityRole="button" onPress={onOpenPlus} style={styles.plusLink} accessibilityHint={tr('Подписка для родителей')}>
          <Text style={styles.plusLinkText}>✨ {tr('Ками Плюс — для родителей')} ›</Text>
        </Pressable>
      )}
      {levelOpen && !!level && (
        <Modal transparent animationType="fade" visible onRequestClose={() => setLevelOpen(false)}>
          <Pressable style={styles.lvBackdrop} onPress={() => setLevelOpen(false)} accessibilityLabel={tr('Закрыть')}>
            <Pressable style={styles.lvCard} onPress={() => {}}>
              <View style={styles.lvBadge}><Text style={styles.lvNum}>{level.level}</Text></View>
              <Text style={styles.cardTitle}>{tr('Уровень знаний: {0}', level.level)}</Text>
              <ProgressBar value={Math.min(1, (level.correct - level.from) / Math.max(1, level.to - level.from))} />
              <Text style={styles.lvText}>{tr('До уровня {0} — ещё {1} верных ответов.', level.level + 1, Math.max(0, level.to - level.correct))}</Text>
              <Text style={styles.lvText}>{tr('Уровень растёт с каждым верным ответом. За каждый новый уровень — +50 очков в лигу.')}</Text>
              <Button title={tr('Понятно')} onPress={() => setLevelOpen(false)} />
            </Pressable>
          </Pressable>
        </Modal>
      )}
    </ScrollView>
  );
}

let styles;
registerStyles(() => {
  styles = StyleSheet.create({
  nag: { backgroundColor: surf('#F3ECFC'), borderColor: '#B07CE8', borderWidth: 1.5, borderRadius: 16, padding: 12, gap: 10 },
  nagTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  nagTitle: { flex: 1, fontSize: 15, fontWeight: '800', color: ink('#4B2A8A') },
  nagClose: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', marginTop: -6, marginRight: -6 },
  nagCloseText: { fontSize: 16, fontWeight: '800', color: colors.muted },
  nagBtns: { flexDirection: 'row', gap: 8 },
  nagBtn: { flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#8B5CD6' },
  nagBtnText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  nagBtnGhost: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: '#B07CE8' },
  nagBtnGhostText: { fontSize: 15, fontWeight: '800', color: ink('#6B3FB8') },
  plusLink: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  plusLinkText: { fontSize: 14, fontWeight: '800', color: ink('#6B3FB8') },
  lvBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  lvCard: { alignSelf: 'stretch', backgroundColor: colors.card, borderRadius: radius.xl, padding: 22, gap: 12, alignItems: 'stretch' },
  lvBadge: { alignSelf: 'center', width: 84, height: 84, borderRadius: 42, backgroundColor: '#3D7BF2', borderWidth: 5, borderColor: line('#BFD3FB'), alignItems: 'center', justifyContent: 'center' },
  lvNum: { fontSize: 36, fontWeight: '900', color: '#FFFFFF' },
  lvText: { fontSize: 15, color: colors.muted, textAlign: 'center' },
  hero: { gap: 10, padding: 18, borderRadius: radius.xl, backgroundColor: colors.card, borderWidth: 2, borderColor: colors.green },
  heroLabel: { fontSize: 13, fontWeight: '800', color: colors.green, textTransform: 'uppercase', letterSpacing: 0.5 },
  heroTitle: { fontSize: 21, fontWeight: '900', color: colors.text },
  heroText: { fontSize: 15, color: colors.muted },
  subjectCard: { gap: 10, padding: 14, borderRadius: radius.lg, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  subjectGo: { fontSize: 15, fontWeight: '800', color: colors.green },
  smallButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  smallButtonText: { fontSize: 14, fontWeight: '700', color: colors.green },
  wrap: { padding: 20, gap: 14 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  hello: { fontSize: 24, fontWeight: '800', color: colors.text, flexShrink: 1 },
  chips: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  refresh: { width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderColor: line('#C9D0CB'), backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  refreshText: { fontSize: 20, fontWeight: '700', color: colors.green, marginTop: -2 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  chipText: { fontWeight: '800', fontSize: 15 },
  banner: { backgroundColor: surf('#FBF1D6'), borderRadius: radius.md, padding: 12 },
  bannerText: { color: ink('#7A5200'), fontWeight: '700', fontSize: 15 },
  cardTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  freezeChip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: surf('#E6F0FB'), paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  freezeText: { color: ink('#1D5A9E'), fontWeight: '700', fontSize: 13 },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  dayCol: { alignItems: 'center', gap: 4 },
  dayLetter: { fontSize: 12, color: colors.muted },
  dayDot: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.track, alignItems: 'center', justifyContent: 'center' },
  dayDone: { backgroundColor: colors.orange },
  dayFrozen: { backgroundColor: '#4A90D9' },
  dayCovered: { backgroundColor: colors.orangeLight },
  dayToday: { borderWidth: 2, borderColor: colors.orange, backgroundColor: colors.card },
  hint: { fontSize: 13, color: colors.orangeText },
  hintDone: { fontSize: 13, fontWeight: '700', color: colors.greenDark },
  kamiRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  review: { flexDirection: 'row', alignItems: 'center', gap: 12, borderColor: '#4A90D9', backgroundColor: surf('#EEF5FC') },
  reviewTitle: { fontSize: 16, fontWeight: '800', color: ink('#1D5A9E') },
  reviewButton: { minHeight: 44, paddingHorizontal: 14, borderRadius: radius.md, backgroundColor: '#2F6FB7', justifyContent: 'center' },
  reviewButtonText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  bubble: { flex: 1, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: radius.lg, borderBottomLeftRadius: 4, padding: 12 },
  bubbleText: { fontSize: 15, lineHeight: 21, color: colors.text },
  examCard: { gap: 10, padding: 14, borderRadius: radius.lg, borderWidth: 2, borderColor: '#7A5AF8', backgroundColor: surf('#F4F1FF') },
  examHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  examTitle: { fontSize: 16, fontWeight: '800', color: ink('#4A2DB3') },
  extraCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg, borderWidth: 2, borderColor: line('#B2CCFF'), backgroundColor: surf('#F5F8FF') },
  extraIcon: { fontSize: 32 },
  topicsBanner: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.green, backgroundColor: colors.greenLight },
  leagueCard: { borderColor: line('#F5C443'), backgroundColor: surf('#FFFBEB') },
  holidayCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg, borderWidth: 2, borderColor: line('#84CAFF'), backgroundColor: surf('#EFF8FF') },
  holidayIcon: { fontSize: 32 },
  dailyCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, borderWidth: 2, borderColor: line('#F5C443'), backgroundColor: surf('#FFFBEB') },
  streakReward: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  streakRewardReady: { borderWidth: 2, borderColor: line('#F79009'), backgroundColor: surf('#FFF4E5') },
  cheerCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.green, backgroundColor: colors.greenLight },
  cheerTitle: { fontSize: 16, fontWeight: '800', color: colors.greenDark },
  chestCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, borderWidth: 2, borderColor: line('#D9A92B'), backgroundColor: surf('#FFFBEB') },
  chestTitle: { fontSize: 16, fontWeight: '800', color: ink('#7A5200') },
  chestArrow: { fontSize: 26, color: ink('#7A5200') },
  subjectRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bubbleHint: { fontSize: 12, color: colors.muted, marginTop: 6 },
  h2: { fontSize: 18, fontWeight: '700', color: colors.text, marginTop: 4 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  subject: { fontSize: 16, fontWeight: '700', color: colors.text },
  muted: { fontSize: 14, color: colors.muted },
  small: { fontSize: 13, color: colors.muted },
  link: { fontSize: 14, fontWeight: '700', color: colors.green, paddingVertical: 12 },
});
});

// Год итогов: в январе — прошлый.
const yearOf = () => { const d = new Date(); return d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear(); };
let yrStyles;
registerStyles(() => {
  yrStyles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#1F7A52', borderRadius: 20, padding: 14, borderBottomWidth: 4, borderBottomColor: '#155A3C' },
  title: { fontSize: 18, fontWeight: '900', color: '#FFFFFF' },
  text: { fontSize: 13, fontWeight: '600', color: '#E6F4EC' },
  go: { fontSize: 30, fontWeight: '800', color: '#FFFFFF' },
});
});
