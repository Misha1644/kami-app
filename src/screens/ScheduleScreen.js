// Расписание: ученик вносит свои уроки по дням недели.
// По нему главная показывает, к каким предметам готовиться на следующий учебный день.
import CoinBalance, { coinRow } from '../components/CoinBalance';
import { useState } from 'react';
import { ScrollView, View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import { Button, Card } from '../components/ui';
import { colors, radius, line, registerStyles, surf } from '../theme';
import { learnedCount, subjectsForGrade, WEEKDAYS, subjectByCode, nextSchoolDay, customCode, isCustom, CUSTOM_MAX } from '../data/content';
import { tr } from '../i18n';
import { suggestions, fmtDate, parseDate, todayIso } from '../data/holidays';

// Каникулы: список, подсказки дат Валенсии и свои даты.
function Holidays({ holidays = [], onAdd, onDelete }) {
  const [custom, setCustom] = useState(false);
  const [kind, setKind] = useState('short');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const today = todayIso();
  const list = holidays.filter((h) => h.end_date >= today);
  const hints = suggestions(holidays);

  async function add(k, start, end) {
    setBusy(true);
    setError('');
    try {
      await onAdd(k, start, end);
      setCustom(false);
      setFrom('');
      setTo('');
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  function addCustom() {
    const start = parseDate(from);
    const end = parseDate(to);
    if (!start || !end) return setError(tr('Напиши даты так: 22.12.2026'));
    if (end < start) return setError(tr('Конец каникул должен быть позже начала.'));
    if ((new Date(end) - new Date(start)) / 86400000 > 120) return setError(tr('Каникулы не могут быть длиннее 120 дней.'));
    if (holidays.some((h) => h.start_date <= end && h.end_date >= start)) return setError(tr('Эти даты пересекаются с уже добавленными каникулами.'));
    add(kind, start, end);
  }

  return (
    <View style={{ gap: 10 }}>
      <Text style={styles.h2}>{tr('Каникулы')}</Text>
      <Text style={styles.muted}>{tr('На каникулах хватит повторить хотя бы одно слово в день. Летом Ками повторит с тобой весь год по расписанию, а в конце лета подготовит к новому классу.')}</Text>

      {list.length > 0 && (
        <Card style={{ paddingVertical: 4 }}>
          {list.map((h, i) => (
            <View key={h.id} style={[styles.lesson, i < list.length - 1 && styles.lessonBorder]}>
              <Text style={styles.holidayIcon}>{h.kind === 'summer' ? '☀️' : '🎄'}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.subject}>{h.kind === 'summer' ? tr('Летние каникулы') : tr('Каникулы')}</Text>
                <Text style={styles.small}>{fmtDate(h.start_date)} – {fmtDate(h.end_date)}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={tr('Удалить каникулы')}
                onPress={() => onDelete(h.id).catch((e) => setError(e.message))}
                style={styles.remove}
              >
                <Text style={styles.removeText}>✕</Text>
              </Pressable>
            </View>
          ))}
        </Card>
      )}

      {hints.length > 0 && (
        <View style={{ gap: 8 }}>
          <Text style={styles.small}>{tr('Школьный календарь Валенсии — нажми, чтобы добавить:')}</Text>
          <View style={styles.grid}>
            {hints.map((h) => (
              <Pressable
                key={h.key}
                accessibilityRole="button"
                disabled={busy}
                onPress={() => add(h.kind, h.start, h.end)}
                style={[styles.subjectChip, styles.newChip]}
              >
                <Text style={styles.newChipText}>
                  + {tr(h.name)}: {fmtDate(h.start).slice(0, 5)} – {fmtDate(h.end).slice(0, 5)}{h.approx ? ` (${tr('примерно')})` : ''}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {!custom ? (
        <Text style={styles.link} onPress={() => { setCustom(true); setError(''); }} accessibilityRole="button">{tr('+ Свои даты каникул')}</Text>
      ) : (
        <View style={{ gap: 8 }}>
          <View style={styles.grid}>
            {[['short', tr('Короткие каникулы')], ['summer', tr('Летние каникулы')]].map(([k, label]) => (
              <Pressable
                key={k}
                accessibilityRole="button"
                accessibilityState={{ selected: kind === k }}
                onPress={() => setKind(k)}
                style={[styles.subjectChip, kind === k && styles.kindActive]}
              >
                <Text style={[styles.subjectChipText, kind === k && { color: '#FFFFFF', fontWeight: '700' }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              value={from}
              onChangeText={(t) => { setFrom(t); setError(''); }}
              placeholder={tr('с 22.12.2026')}
              placeholderTextColor="#8A928E"
              keyboardType="numbers-and-punctuation"
              returnKeyType="next"
              maxLength={10}
            />
            <TextInput
              style={[styles.input, { flex: 1 }]}
              value={to}
              onChangeText={(t) => { setTo(t); setError(''); }}
              placeholder={tr('по 06.01.2027')}
              placeholderTextColor="#8A928E"
              keyboardType="numbers-and-punctuation"
              returnKeyType="done"
              onSubmitEditing={addCustom}
              maxLength={10}
            />
          </View>
          <Pressable accessibilityRole="button" disabled={busy} onPress={addCustom} style={styles.saveButton}>
            <Text style={styles.saveText}>{tr('Добавить каникулы')}</Text>
          </Pressable>
          <Text style={styles.link} onPress={() => { setCustom(false); setError(''); }} accessibilityRole="button">{tr('Отмена')}</Text>
        </View>
      )}
      {!!error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

export default function ScheduleScreen({ topics = [], learned, currentTopics = {}, onSetTopic, onOpenMap, onDone, schedule, onSaveDay, holidays, onAddHoliday, onDeleteHoliday }) {
  const [day, setDay] = useState(nextSchoolDay().weekday);
  const [adding, setAdding] = useState(false);
  const [picking, setPicking] = useState(null); // номер урока, у которого раскрыт выбор темы
  const [error, setError] = useState('');
  const [customName, setCustomName] = useState('');
  const [typing, setTyping] = useState(false);
  const lessons = schedule[day] || [];

  // Свои предметы, которые уже есть в расписании на любой день, — чтобы не вводить заново.
  const myCustom = [...new Set(Object.values(schedule).flat().filter(isCustom))];

  function addLesson(code) {
    update([...lessons, code]);
    setAdding(false);
    setTyping(false);
    setCustomName('');
  }

  function addCustom() {
    const name = customName.trim();
    if (!name) return setError(tr('Напиши название предмета.'));
    addLesson(customCode(name));
  }

  async function update(codes) {
    setError('');
    try {
      await onSaveDay(day, codes);
    } catch (e) {
      setError(tr('Не удалось сохранить. Проверь интернет и попробуй ещё раз.'));
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      <View style={coinRow}>
        <Text style={[styles.h1, { flex: 1 }]}>{tr('Расписание')}</Text>
        <CoinBalance />
      </View>
      <Text style={styles.muted}>{tr('Внеси уроки — и Ками будет готовить тебя к завтрашним предметам.')}</Text>
      {(() => {
        // Понятный путь: пусто — как заполнять; всё заполнено — куда идти дальше.
        const filled = [1, 2, 3, 4, 5].filter((d) => (schedule[d] || []).length > 0).length;
        if (filled === 0) {
          return (
            <View style={styles.steps}>
              <Text style={styles.stepsTitle}>{tr('Как заполнить — 3 шага')}</Text>
              <Text style={styles.stepsLine}>1. {tr('Выбери день недели сверху')}</Text>
              <Text style={styles.stepsLine}>2. {tr('Нажми «+ Добавить урок» и выбери предмет — по порядку, как в школе')}</Text>
              <Text style={styles.stepsLine}>3. {tr('Повтори для всех дней с понедельника по пятницу')}</Text>
            </View>
          );
        }
        if (filled < 5) {
          return <Text style={styles.hint}>✏️ {tr('Заполнено дней: {0} из 5. Осталось совсем чуть-чуть!', filled)}</Text>;
        }
        return onDone ? (
          <View style={styles.steps}>
            <Text style={styles.stepsTitle}>🎉 {tr('Расписание готово!')}</Text>
            <Text style={styles.stepsLine}>{tr('Теперь на «Сегодня» тебя ждёт урок к завтрашним предметам.')}</Text>
            <Button title={tr('К уроку')} onPress={onDone} />
          </View>
        ) : null;
      })()}
      {onSetTopic && topics.length > 0 && (
        <Text style={styles.hint}>📚 {tr('Нажми на урок, чтобы выбрать тему, которую сейчас проходите в классе.')}</Text>
      )}

      <View style={styles.days} accessibilityRole="tablist">
        {WEEKDAYS.map((label, i) => {
          const wd = i + 1;
          const active = wd === day;
          return (
            <Pressable
              key={label}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => { setDay(wd); setAdding(false); setTyping(false); setPicking(null); }}
              style={[styles.day, active && styles.dayActive]}
            >
              <Text style={[styles.dayText, active && styles.dayTextActive]}>{label}</Text>
              <Text style={[styles.dayCount, active && styles.dayTextActive]}>{(schedule[wd] || []).length}</Text>
            </Pressable>
          );
        })}
      </View>

      <Card style={{ paddingVertical: 4 }}>
        {lessons.length === 0 && <Text style={[styles.muted, { paddingVertical: 14 }]}>{tr('Уроков пока нет.')}</Text>}
        {lessons.map((code, i) => {
          const s = subjectByCode(code);
          const list = topics.filter((t) => t.subjectCode === code);
          const chosen = list.find((t) => t.id === currentTopics[code]);
          const canPick = !!onSetTopic && list.length > 0;
          const open = picking === i && canPick;
          return (
            <View key={`${code}-${i}`} style={i < lessons.length - 1 && styles.lessonBorder}>
              <View style={styles.lesson}>
                <Text style={styles.num}>{i + 1}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={canPick ? tr('Выбрать тему: {0}', s.es) : s.es}
                  disabled={!canPick}
                  onPress={() => setPicking(open ? null : i)}
                  style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}
                >
                  <Text style={styles.subject}>{s.es}</Text>
                  {canPick ? (
                    <Text style={[styles.small, chosen && styles.topicChosen]} numberOfLines={1}>
                      {chosen ? `📚 ${chosen.title}` : tr('Тема не выбрана — нажми')} {open ? '▾' : '›'}
                    </Text>
                  ) : (
                    <Text style={styles.small}>{tr(s.ru)}</Text>
                  )}
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={tr('Убрать урок {0}', s.es)}
                  onPress={() => { update(lessons.filter((_, j) => j !== i)); setPicking(null); }}
                  style={styles.remove}
                >
                  <Text style={styles.removeText}>✕</Text>
                </Pressable>
              </View>
              {open && (
                <View style={styles.topicList}>
                  <Text style={styles.small}>{tr('Что сейчас проходите по предмету {0}?', s.es)}</Text>
                  {onOpenMap && (
                    <Pressable accessibilityRole="button" onPress={() => { setPicking(null); onOpenMap(code); }} style={styles.mapLink}>
                      <Text style={styles.mapLinkText}>{tr('🗺 Открыть карту тем ›')}</Text>
                    </Pressable>
                  )}
                  {list.map((t) => {
                    const on = t.id === currentTopics[code];
                    // Статус темы: выучена / начата / не начата — текстом и цветом, не только цветом.
                    const n = learned ? learnedCount(t, learned) : 0;
                    const st = n >= t.words.length ? 'done' : n > 0 ? 'started' : 'new';
                    const stText = st === 'done' ? tr('✓ Пройдено') : st === 'started' ? tr('Начато · {0}/{1}', n, t.words.length) : tr('Не пройдено');
                    return (
                      <Pressable
                        key={t.id}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on }}
                        accessibilityLabel={`${t.title}. ${t.titleRu || ''}. ${stText}${on ? '. ' + tr('проходим сейчас') : ''}`}
                        onPress={() => { onSetTopic(code, t.id); setPicking(null); }}
                        style={[styles.topicItem, styles.topicRow, on && styles.topicItemOn]}
                      >
                        <Text style={[styles.radio, on && { color: '#FFFFFF' }]}>{on ? '●' : '○'}</Text>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={[styles.topicTitle, on && { color: '#FFFFFF' }]}>{t.title}</Text>
                          {!!t.titleRu && <Text style={[styles.small, on && { color: '#E6F4EC' }]}>{t.titleRu}</Text>}
                          {on && <Text style={styles.nowText}>{tr('проходим сейчас')}</Text>}
                        </View>
                        <View style={[styles.status, st === 'done' ? styles.statusDone : st === 'started' ? styles.statusStarted : styles.statusNew]}>
                          <Text style={[styles.statusText, { color: st === 'done' ? colors.greenDark : st === 'started' ? '#9A4A10' : colors.muted }]}>{stText}</Text>
                        </View>
                      </Pressable>
                    );
                  })}
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{ selected: !chosen }}
                    onPress={() => { onSetTopic(code, null); setPicking(null); }}
                    style={[styles.topicItem, styles.topicUnknown]}
                  >
                    <View style={styles.topicRowInner}>
                      <Text style={styles.radio}>{!chosen ? '●' : '○'}</Text>
                      <Text style={[styles.topicTitle, { flex: 1 }]}>{tr('Не знаю — по порядку программы')}</Text>
                    </View>
                  </Pressable>
                </View>
              )}
            </View>
          );
        })}
      </Card>

      {lessons.length < 8 && !adding && (
        <Pressable accessibilityRole="button" onPress={() => setAdding(true)} style={styles.addButton}>
          <Text style={styles.addText}>{tr('+ Добавить урок')}</Text>
        </Pressable>
      )}

      {adding && (
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>{tr('Какой предмет {0}-м уроком?', lessons.length + 1)}</Text>
          <View style={styles.grid}>
            {subjectsForGrade().map((s) => (
              <Pressable
                key={s.code}
                accessibilityRole="button"
                onPress={() => addLesson(s.code)}
                style={styles.subjectChip}
              >
                <Text style={styles.subjectChipText}>{s.es}</Text>
              </Pressable>
            ))}
            {myCustom.map((code) => (
              <Pressable
                key={code}
                accessibilityRole="button"
                onPress={() => addLesson(code)}
                style={[styles.subjectChip, styles.customChip]}
              >
                <Text style={[styles.subjectChipText, styles.customChipText]}>{subjectByCode(code).es}</Text>
              </Pressable>
            ))}
            {!typing && (
              <Pressable
                accessibilityRole="button"
                onPress={() => { setTyping(true); setError(''); }}
                style={[styles.subjectChip, styles.newChip]}
              >
                <Text style={styles.newChipText}>{tr('+ Свой предмет')}</Text>
              </Pressable>
            )}
          </View>

          {typing && (
            <View style={{ gap: 8 }}>
              <Text style={styles.label}>{tr('Название предмета')}</Text>
              <TextInput
                style={styles.input}
                value={customName}
                onChangeText={(t) => { setCustomName(t); setError(''); }}
                maxLength={CUSTOM_MAX}
                placeholder={tr('Например, Robótica')}
                placeholderTextColor="#8A928E"
                autoFocus
                returnKeyType="done"
                onSubmitEditing={addCustom}
              />
              <Pressable accessibilityRole="button" onPress={addCustom} style={styles.saveButton}>
                <Text style={styles.saveText}>{tr('Добавить')}</Text>
              </Pressable>
            </View>
          )}
          <Text
            style={styles.link}
            onPress={() => { setAdding(false); setTyping(false); setCustomName(''); }}
            accessibilityRole="button"
          >{tr('Отмена')}</Text>
        </View>
      )}

      {!!error && <Text style={styles.error}>{error}</Text>}

      {onAddHoliday && <Holidays holidays={holidays} onAdd={onAddHoliday} onDelete={onDeleteHoliday} />}
    </ScrollView>
  );
}

let styles;
registerStyles(() => {
  styles = StyleSheet.create({
  wrap: { padding: 20, gap: 14 },
  steps: { gap: 8, padding: 14, borderRadius: radius.lg, backgroundColor: colors.card, borderWidth: 2, borderColor: colors.green },
  stepsTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  stepsLine: { fontSize: 15, color: colors.text, lineHeight: 21 },
  hint: { fontSize: 14, color: colors.greenDark, backgroundColor: colors.greenLight, padding: 12, borderRadius: radius.md, lineHeight: 20 },
  topicChosen: { color: colors.greenDark, fontWeight: '700' },
  topicList: { gap: 6, paddingBottom: 12, paddingLeft: 36 },
  topicItem: { padding: 12, minHeight: 48, borderRadius: radius.md, backgroundColor: colors.bg, justifyContent: 'center' },
  topicItemOn: { backgroundColor: colors.green },
  topicUnknown: { borderWidth: 1, borderColor: colors.border, backgroundColor: 'transparent' },
  topicTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  topicRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  topicRowInner: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  radio: { fontSize: 18, color: colors.green, width: 20, textAlign: 'center' },
  nowText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF', textTransform: 'uppercase' },
  status: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, maxWidth: 120 },
  statusDone: { backgroundColor: surf('#E3F4EA') },
  statusStarted: { backgroundColor: surf('#FDEBD9') },
  statusNew: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  statusText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF', textAlign: 'center' },
  h1: { fontSize: 24, fontWeight: '800', color: colors.text },
  h2: { fontSize: 20, fontWeight: '800', color: colors.text, marginTop: 10 },
  holidayIcon: { fontSize: 22, width: 28, textAlign: 'center' },
  kindActive: { backgroundColor: colors.green, borderColor: colors.green },
  muted: { fontSize: 14, color: colors.muted },
  small: { fontSize: 13, color: colors.muted },
  label: { fontSize: 15, fontWeight: '700', color: colors.text },
  days: { flexDirection: 'row', gap: 8 },
  day: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: radius.md, borderWidth: 1.5, borderColor: line('#C9D0CB'), backgroundColor: colors.card, minHeight: 52, justifyContent: 'center' },
  dayActive: { backgroundColor: colors.green, borderColor: colors.green },
  dayText: { fontSize: 15, fontWeight: '700', color: colors.text },
  dayCount: { fontSize: 12, color: colors.muted },
  dayTextActive: { color: '#FFFFFF' },
  lesson: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  lessonBorder: { borderBottomWidth: 1, borderBottomColor: colors.track },
  num: { width: 24, fontSize: 15, fontWeight: '800', color: colors.muted, textAlign: 'center' },
  subject: { fontSize: 16, fontWeight: '700', color: colors.text },
  wordsButton: { minHeight: 36, paddingHorizontal: 10, borderRadius: radius.sm, backgroundColor: colors.greenLight, justifyContent: 'center' },
  wordsText: { fontSize: 13, fontWeight: '700', color: colors.greenDark },
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  removeText: { fontSize: 16, color: colors.muted },
  addButton: { minHeight: 52, borderRadius: radius.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: line('#9AA49F'), alignItems: 'center', justifyContent: 'center' },
  addText: { fontSize: 16, fontWeight: '700', color: colors.green },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  subjectChip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: radius.sm, borderWidth: 1.5, borderColor: line('#C9D0CB'), backgroundColor: colors.card },
  subjectChipText: { fontSize: 14, color: colors.text },
  customChip: { borderColor: colors.orange, backgroundColor: colors.orangeLight },
  customChipText: { color: colors.orangeText },
  newChip: { borderStyle: 'dashed', borderColor: colors.green },
  newChipText: { fontSize: 14, fontWeight: '700', color: colors.green },
  input: { minHeight: 50, borderWidth: 1.5, borderColor: line('#C9D0CB'), borderRadius: radius.md, paddingHorizontal: 14, fontSize: 16, backgroundColor: colors.card, color: colors.text },
  saveButton: { minHeight: 50, borderRadius: radius.md, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  saveText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
  link: { fontSize: 15, fontWeight: '700', color: colors.green, paddingVertical: 12 },
  error: { color: colors.danger, fontSize: 14 },
  mapLink: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  mapLinkText: { fontSize: 15, fontWeight: '800', color: colors.green },
});
});
