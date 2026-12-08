// Путь по дням на главной (как в Duolingo): завтрашние уроки, потом послезавтрашние и т. д.
// День открывается, когда пройдены все уроки предыдущих дней.
// Какие уроки дня пройдены — хранится на телефоне: { 'ГГГГ-ММ-ДД': ['math', 'bio'] }.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { tr } from '../i18n';

const KEY = (studentId) => `kami.daypath.${studentId}`;
const WEEKDAYS = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
// «Уроки на …»: винительный падеж для подсказок.
const WEEKDAYS_ON = ['воскресенье', 'понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу'];

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Ближайшие n учебных дней после сегодняшнего: без выходных и без каникул ученика.
export function upcomingSchoolDays(n, holidays = [], now = new Date()) {
  const out = [];
  const d = new Date(now);
  d.setHours(12, 0, 0, 0);
  let guard = 0;
  while (out.length < n && guard < 60) {
    guard += 1;
    d.setDate(d.getDate() + 1);
    const wd = d.getDay();
    if (wd === 0 || wd === 6) continue;
    const date = iso(d);
    if (holidays.some((h) => h.start_date <= date && h.end_date >= date)) continue;
    const ahead = Math.round((d - new Date(new Date(now).setHours(12, 0, 0, 0))) / 86400000);
    const name = ahead === 1 ? tr('Завтра') : ahead === 2 ? tr('Послезавтра') : tr(WEEKDAYS[wd]);
    const on = ahead === 1 ? tr('завтра') : ahead === 2 ? tr('послезавтра') : tr(WEEKDAYS_ON[wd]);
    out.push({ date, weekday: wd, label: name, onLabel: on, dateText: `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}` });
  }
  return out;
}

export async function loadDayPath(studentId) {
  try {
    return JSON.parse((await AsyncStorage.getItem(KEY(studentId))) || '{}');
  } catch (e) {
    return {};
  }
}

export async function saveDayPath(studentId, map) {
  // Прошедшие дни больше не нужны.
  const today = iso(new Date());
  const kept = Object.fromEntries(Object.entries(map).filter(([date]) => date > today));
  try { await AsyncStorage.setItem(KEY(studentId), JSON.stringify(kept)); } catch (e) { /* не страшно */ }
  return kept;
}

// Урок по предмету пройден — отмечаем ближайший день, где этот предмет ещё не пройден.
export function markLessonDone(map, days, schedule, code) {
  for (const day of days) {
    const codes = schedule[day.weekday] || [];
    const done = map[day.date] || [];
    if (codes.includes(code) && !done.includes(code)) {
      return { ...map, [day.date]: [...done, code] };
    }
  }
  return map;
}
