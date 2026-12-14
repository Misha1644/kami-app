// Все запросы к базе в одном месте. Экраны не обращаются к Supabase напрямую.
// Монеты, серия и покупки меняются только через функции в базе (rpc) — так их нельзя накрутить.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { topics as localTopics } from '../data/content';
import { tr } from '../i18n';

const STUDENT_FIELDS = 'id, nickname, grade, course, native_lang, coins, streak_freezes, kami_color, daily_goal, avatar, bg, music, hat, chests_lesson, chests_skin, friends_enabled';

// Темы со словами. Если база недоступна — берём встроенный контент, чтобы приложение работало.
// Язык озвучки слова: в Valencià слова валенсийские, остальное — испанский.
// В валенсийском курсе всё на валенсийском, кроме Lengua Castellana.
export const langFor = (subjectCode, course = 'es') => (
  subjectCode === 'val' || (course === 'va' && subjectCode !== 'len') ? 'ca-ES' : 'es-ES'
);
// Слова нужного курса: у Valencià и Lengua Castellana слова общие (course = 'es'), у остальных — свои.
const wordInCourse = (w, subjectCode, course) => (
  course === 'va' && subjectCode !== 'val' && subjectCode !== 'len' ? w.course === 'va' : (w.course || 'es') === 'es'
);

// Темы класса ученика + общие темы ('ESO'). Если по предмету нет тем для этого класса
// (например, Biología во 2º ESO), берём темы того же предмета из другого класса.
export async function loadTopics(grade = '1º ESO', course = 'es') {
  const { data, error } = await supabase
    .from('topics')
    .select('id, grade, subject, subject_code, title, title_va, title_ru, title_en, title_ar, sort, words(id, es, ru, en, ar, teacher, sort, course)')
    .order('sort')
    .order('sort', { referencedTable: 'words' });
  if (error || !data?.length) return grade === '1º ESO' ? localTopics : [];
  const mine = data.filter((t) => t.grade === grade || t.grade === 'ESO');
  const covered = new Set(mine.map((t) => t.subject_code));
  // Чужие темы берём только из той же ступени (Primaria или ESO); физики-химии и технологии в Primaria нет.
  const primaria = grade.includes('Primaria');
  const sameStage = (g) => g !== 'ESO' && g.includes('Primaria') === primaria;
  const borrowed = data.filter((t) => !covered.has(t.subject_code) && t.grade !== grade && sameStage(t.grade)
    && !(primaria && ['fyq', 'tec'].includes(t.subject_code)));
  return [...mine, ...borrowed].map((t) => ({
    id: t.id,
    subject: t.subject,
    subjectCode: t.subject_code,
    title: course === 'va' && t.title_va ? t.title_va : t.title,
    titleRu: t.title_ru,
    titleEn: t.title_en,
    titleAr: t.title_ar,
    words: (t.words || []).filter((w) => wordInCourse(w, t.subject_code, course)).map((w) => ({ ...w, lang: langFor(t.subject_code, course) })),
  }));
}

// В аккаунте родителя может быть до 3 детей. Кто сейчас занимается — запоминаем на этом устройстве.
const ACTIVE_KEY = 'kami:activeStudent';
export async function setActiveStudent(id) {
  try { if (id) await AsyncStorage.setItem(ACTIVE_KEY, id); else await AsyncStorage.removeItem(ACTIVE_KEY); } catch (e) { /* не страшно */ }
}

export async function getStudent() {
  let id = null;
  try { id = await AsyncStorage.getItem(ACTIVE_KEY); } catch (e) { /* нет — берём первого */ }
  if (id) {
    const { data } = await supabase.from('students').select(STUDENT_FIELDS).eq('id', id).maybeSingle();
    if (data) return data;
  }
  const { data, error } = await supabase
    .from('students')
    .select(STUDENT_FIELDS)
    .order('created_at')
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

// Все дети аккаунта (для переключения в «Для взрослых»).
export async function listStudents() {
  const { data, error } = await supabase.from('students').select('id, nickname, grade').order('created_at');
  if (error) throw error;
  return data || [];
}

export async function createStudent({ nickname, nativeLang, grade = '1º ESO', course = 'es' }) {
  const { data: userData } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from('students')
    .insert({ parent_id: userData.user.id, nickname: nickname.trim(), native_lang: nativeLang, grade, course })
    .select(STUDENT_FIELDS)
    .single();
  if (error) {
    if (String(error.message).includes('max kids')) throw new Error(tr('В одном аккаунте может быть не больше 3 детей.'));
    throw error;
  }
  return data;
}

// { [wordId]: true } для слов, на которые ученик хоть раз ответил верно.
export async function loadLearned(studentId) {
  const { data, error } = await supabase
    .from('progress')
    .select('word_id')
    .eq('student_id', studentId)
    .not('learned_at', 'is', null);
  if (error) throw error;
  return Object.fromEntries(data.map((r) => [r.word_id, true]));
}

// Ответ ученика. Возвращает { coins, words_today, daily_goal, goal_bonus } или null при ошибке.
export async function recordAnswer(studentId, wordId, correct, review) {
  const params = { p_student: studentId, p_word: wordId, p_correct: correct };
  if (review) params.p_review = true; // повторение: 3 очка в лигу вместо 5
  let { data, error } = await supabase.rpc('record_answer', params);
  if (error && review) { // старая база без p_review — записать ответ всё равно
    ({ data, error } = await supabase.rpc('record_answer', { p_student: studentId, p_word: wordId, p_correct: correct }));
  }
  if (error) {
    console.warn('record_answer failed', error.message);
    return null;
  }
  return data;
}

// Ошибку исправили в конце урока — засчитать как верный ответ с первого раза (и убрать ошибку).
export async function fixAnswer(studentId, wordId, review) {
  const params = { p_student: studentId, p_word: wordId };
  if (review) params.p_review = true;
  let { data, error } = await supabase.rpc('fix_answer', params);
  if (error && review) ({ data, error } = await supabase.rpc('fix_answer', { p_student: studentId, p_word: wordId }));
  if (error) {
    console.warn('fix_answer failed', error.message);
    return recordAnswer(studentId, wordId, true, review);
  }
  return data;
}

// История предмета в магазине: { in_shop_today, last_day, times, first_day }.
export async function loadItemHistory(itemId) {
  const { data, error } = await supabase.rpc('item_history', { p_item: itemId });
  if (error) throw new Error(error.message);
  return data;
}

// Для каталога: { [id]: { last: 'YYYY-MM-DD' | null, times } } — когда вещь была на витрине.
export async function loadItemsLastSeen() {
  const { data, error } = await supabase.rpc('items_last_seen');
  if (error) throw new Error(error.message);
  return data || {};
}

// Тест уровня: слова, которые ребёнок уже знает, — отметить выученными (без монет и очков).
export async function markKnown(studentId, wordIds) {
  if (!wordIds.length) return null;
  const { data, error } = await supabase.rpc('mark_known', { p_student: studentId, p_words: wordIds });
  if (error) { console.warn('mark_known failed', error.message); return null; }
  return data;
}

// Уровень знаний: { level, correct, from, to, new_levels: [..], points_per_level }.
export async function loadLevel(studentId) {
  const { data, error } = await supabase.rpc('my_level', { p_student: studentId });
  if (error) { console.warn('my_level failed', error.message); return null; }
  return data;
}

// Серия: { streak, freezes, used_freezes, week: [{ day, status: 'done'|'frozen'|'none' }] }.
// Если были пропуски, на которые хватает заморозок, база тратит их и сохраняет серию.
export async function loadStreak(studentId) {
  const { data, error } = await supabase.rpc('get_streak', { p_student: studentId });
  if (error) return { streak: 0, freezes: 0, used_freezes: 0, week: [] };
  return data;
}

// Сколько слов выучено сегодня (для цели дня).
export async function loadWordsToday(studentId) {
  // «Сегодня» — по Мадриду, как в базе.
  const { data: today } = await supabase.rpc('kami_today');
  if (!today) return 0;
  const { data } = await supabase
    .from('activity_days')
    .select('words_done')
    .eq('student_id', studentId)
    .eq('day', today)
    .maybeSingle();
  return data?.words_done || 0;
}

// Магазин: товары и то, что уже куплено.
export async function loadShop(studentId) {
  const [items, owned, today] = await Promise.all([
    supabase.from('shop_items').select('*').order('sort'), // в т.ч. retired — снятые с продажи (видны только владельцам)
    supabase.from('student_items').select('item_id').eq('student_id', studentId),
    supabase.rpc('shop_today'),
  ]);
  if (items.error) throw items.error;
  // Витрина дня: { [id]: { tag: 'new' | 'back' | null, featured, away — сколько дней вещи не было } }
  const rotation = {};
  for (const r of today.data?.items || []) rotation[r.id] = { tag: r.tag, featured: r.featured, away: r.away, left: r.left };
  return {
    items: items.data,
    owned: new Set((owned.data || []).map((r) => r.item_id)),
    rotation,
    rotationDay: today.data?.day || null,
    nextAt: today.data?.next_at || null,
  };
}

const SHOP_ERRORS = {
  'not enough coins': 'Не хватает монет. Учи слова — за каждое верное слово 1 монета.',
  'max freezes': 'Больше двух заморозок держать нельзя.',
  'already owned': 'Это уже куплено.',
  'plus only': 'Магазин работает с Ками Плюс.',
  'not for sale': 'Эта вещь не продаётся.',
};

// Покупка. Возвращает { coins, freezes, kami_color } или бросает ошибку с понятным текстом.
export async function buyItem(studentId, itemId) {
  const { data, error } = await supabase.rpc('buy_item', { p_student: studentId, p_item: itemId });
  if (error) throw new Error(tr(SHOP_ERRORS[error.message] || error.message));
  return data;
}

// Надеть купленную вещь: цвет Ками, аватар или фон.
export async function equipItem(studentId, itemId) {
  const { error } = await supabase.rpc('equip_item', { p_student: studentId, p_item: itemId });
  if (error) throw new Error(tr('Не получилось. Попробуй ещё раз.'));
}
export const equipColor = equipItem;

// Настройки ученика, которые он меняет сам: цель дня, язык переводов, имя.
export async function updateStudent(studentId, fields) {
  const allowed = {};
  for (const k of ['daily_goal', 'native_lang', 'nickname']) if (k in fields) allowed[k] = fields[k];
  const { error } = await supabase.from('students').update(allowed).eq('id', studentId);
  if (error) throw new Error(tr('Не получилось сохранить. Попробуй ещё раз.'));
}

// Активность по дням за последние N дней: [{ day, words, lessons }].
export async function loadActivity(studentId, days = 14) {
  const from = new Date();
  from.setDate(from.getDate() - days + 1);
  const { data } = await supabase.from('activity_days').select('day, words_done, lessons_done')
    .eq('student_id', studentId).gte('day', from.toISOString().slice(0, 10)).order('day');
  return (data || []).map((r) => ({ day: r.day, words: r.words_done, lessons: r.lessons_done }));
}

// Расписание: { 1: ['mat', 'len', ...], ..., 5: [...] } — коды предметов по порядку уроков.
export async function loadSchedule(studentId) {
  const { data, error } = await supabase
    .from('schedule')
    .select('weekday, slot, subject_code')
    .eq('student_id', studentId)
    .order('weekday')
    .order('slot');
  const result = { 1: [], 2: [], 3: [], 4: [], 5: [] };
  if (error) return result;
  data.forEach((r) => result[r.weekday].push(r.subject_code));
  return result;
}

// Сохранить уроки одного дня целиком.
export async function saveScheduleDay(studentId, weekday, codes) {
  const del = await supabase.from('schedule').delete().eq('student_id', studentId).eq('weekday', weekday);
  if (del.error) throw del.error;
  if (!codes.length) return;
  const rows = codes.map((code, i) => ({ student_id: studentId, weekday, slot: i + 1, subject_code: code }));
  const ins = await supabase.from('schedule').insert(rows);
  if (ins.error) throw ins.error;
}

// ----- Свои слова ученика -----

export async function loadCustomWords(studentId) {
  const { data, error } = await supabase
    .from('custom_words')
    .select('id, subject_code, es, translation, example, learned_at')
    .eq('student_id', studentId)
    .order('created_at');
  if (error) return [];
  return data;
}

export async function addCustomWord(studentId, { subjectCode, es, translation, example }) {
  const { data, error } = await supabase
    .from('custom_words')
    .insert({
      student_id: studentId,
      subject_code: subjectCode,
      es: es.trim(),
      translation: translation.trim(),
      example: example?.trim() ? example.trim() : null,
    })
    .select('id, subject_code, es, translation, example, learned_at')
    .single();
  if (error) {
    if (error.message?.includes('free words limit')) {
      throw new Error(tr('В бесплатной версии можно добавить до 50 своих слов. С Ками Плюс — без лимита.'));
    }
    throw error;
  }
  return data;
}

export async function deleteCustomWord(wordId) {
  const { error } = await supabase.from('custom_words').delete().eq('id', wordId);
  if (error) throw error;
}

// Ответ по своему слову: монета только при первом правильном ответе.
export async function recordCustomAnswer(studentId, wordId, correct) {
  const { data, error } = await supabase.rpc('record_custom_answer', { p_student: studentId, p_word: wordId, p_correct: correct });
  if (error) {
    console.warn('record_custom_answer failed', error.message);
    return null;
  }
  return data;
}

// Урок пройден до конца — именно это засчитывает день в серию.
// Открыть сундук: type = 'lesson' | 'skin'. Что выпало — решает сервер.
export async function openChest(studentId, type) {
  const { data, error } = await supabase.rpc('open_chest', { p_student: studentId, p_type: type });
  if (error) throw new Error(error.message.includes('no chest') ? tr('Сундуков не осталось.') : error.message.includes('plus only') ? tr('Сундуки открываются с Ками Плюс. Они не пропадут — копятся, пока не откроешь.') : tr('Не получилось открыть. Попробуй ещё раз.'));
  return data;
}

// Каникулы ученика: [{ id, kind: 'short' | 'summer', start_date, end_date }]
export async function loadHolidays(studentId) {
  const { data, error } = await supabase.from('student_holidays')
    .select('id, kind, start_date, end_date').eq('student_id', studentId).order('start_date');
  if (error) return [];
  return data;
}

export async function addHoliday(studentId, kind, start, end) {
  const { data, error } = await supabase.from('student_holidays')
    .insert({ student_id: studentId, kind, start_date: start, end_date: end })
    .select('id, kind, start_date, end_date').single();
  if (error) throw new Error(tr('Не получилось сохранить каникулы. Проверь даты и интернет.'));
  return data;
}

export async function deleteHoliday(id) {
  const { error } = await supabase.from('student_holidays').delete().eq('id', id);
  if (error) throw new Error(tr('Не получилось удалить. Попробуй ещё раз.'));
}

// Награды: ежедневная (календарь 1–7) и за серию (10, 50, 100, 200, 300, …).
// { daily: { claimed_today, day }, streak_claimed: [10, 50, …] }
export async function loadRewards(studentId) {
  const { data, error } = await supabase.rpc('rewards_status', { p_student: studentId });
  if (error) return null;
  return data;
}

export async function claimDailyReward(studentId) {
  const { data, error } = await supabase.rpc('claim_daily_reward', { p_student: studentId });
  if (error) throw new Error(error.message.includes('already') ? tr('Сегодняшняя награда уже получена.') : tr('Не получилось забрать награду. Попробуй ещё раз.'));
  return data;
}

export async function claimStreakReward(studentId, days) {
  const { data, error } = await supabase.rpc('claim_streak_reward', { p_student: studentId, p_days: days });
  if (error) {
    if (error.message.includes('already')) throw new Error(tr('Эта награда уже получена.'));
    if (error.message.includes('too short')) throw new Error(tr('Серия пока короче.'));
    throw new Error(tr('Не получилось забрать награду. Попробуй ещё раз.'));
  }
  return data;
}

// «Фразы для школы»: ответы дают монеты, урок — сундук, огонёк не продлевается (миграция 034).
export async function recordExtraAnswer(studentId, correct) {
  const { data, error } = await supabase.rpc('record_extra_answer', { p_student: studentId, p_correct: correct });
  if (error) return null;
  return data;
}

export async function completeExtraLesson(studentId) {
  const { data, error } = await supabase.rpc('complete_extra_lesson', { p_student: studentId });
  if (error) return null;
  return data;
}

// perfect — урок без ошибок с первой попытки (+20 очков в лигу, до 5 раз в день).
export async function completeLesson(studentId, perfect) {
  const params = { p_student: studentId };
  if (perfect) params.p_perfect = true;
  let { data, error } = await supabase.rpc('complete_lesson', params);
  if (error && perfect) ({ data, error } = await supabase.rpc('complete_lesson', { p_student: studentId }));
  if (error) return null;
  return data;
}

// ----- Подписка «Ками Плюс» -----

// { plus: true/false, source: 'comp'|'app_store'|'google_play'|null, expiresAt }
// Статус подписки: { plus, source, expiresAt, trialUsed }. source: comp | trial | app_store | google_play.
// Плюс считается для каждого ребёнка: подписка родителя (обычная — на 1 ребёнка, семейная — до 3),
// пробный период, месяц за монеты или общий бесплатный период.
const NO_PLAN = { plus: false, source: null, expiresAt: null, trialUsed: false, kids: 1, parentPlus: false, coinPrice: 15000, coinsUntil: null };
function normPlan(d) {
  if (!d) return NO_PLAN;
  return {
    plus: !!d.plus, source: d.source, expiresAt: d.expires_at, trialUsed: !!d.trial_used,
    kids: d.kids || 1, parentPlus: !!d.parent_plus, coinPrice: d.coin_price || 15000, coinsUntil: d.coins_until || null,
  };
}
export async function loadPlan(studentId) {
  if (!studentId) return NO_PLAN;
  const { data, error } = await supabase.rpc('student_plan', { p_student: studentId });
  if (error || !data) return NO_PLAN;
  return normPlan(data);
}

// Месяц Ками Плюс за монеты.
export async function buyPlusWithCoins(studentId) {
  const { data, error } = await supabase.rpc('buy_plus_with_coins', { p_student: studentId });
  if (error) {
    if (error.message.includes('not enough coins')) throw new Error(tr('Пока не хватает монет — занимайся каждый день, и накопишь!'));
    if (error.message.includes('free period')) throw new Error(tr('Сейчас Плюс и так бесплатный — монеты пригодятся потом.'));
    if (error.message.includes('already plus')) throw new Error(tr('Ками Плюс уже подключён.'));
    throw new Error(tr('Не получилось. Попробуй ещё раз.'));
  }
  return normPlan(data);
}

// Пробный период Плюса (один раз на аккаунт).
export async function startTrial() {
  const { error } = await supabase.rpc('start_trial');
  if (error) {
    if (error.message.includes('trial used')) throw new Error(tr('Пробный период уже был на этом аккаунте.'));
    if (error.message.includes('already plus')) throw new Error(tr('Ками Плюс уже подключён.'));
    throw new Error(tr('Не получилось включить пробный период. Попробуйте позже.'));
  }
}

// Трудные слова для отчёта родителям: где больше всего ошибок.
export async function loadHardWords(studentId) {
  const [std, own] = await Promise.all([
    supabase.from('progress').select('wrong_count, correct_count, words(es, ru, en, ar)')
      .eq('student_id', studentId).gt('wrong_count', 0).order('wrong_count', { ascending: false }).limit(5),
    supabase.from('custom_words').select('wrong_count, correct_count, es, translation')
      .eq('student_id', studentId).gt('wrong_count', 0).order('wrong_count', { ascending: false }).limit(5),
  ]);
  const list = [
    ...(std.data || []).map((r) => ({ es: r.words?.es, ru: r.words?.ru, en: r.words?.en, ar: r.words?.ar, wrong: r.wrong_count, right: r.correct_count })),
    ...(own.data || []).map((r) => ({ es: r.es, ru: r.translation, wrong: r.wrong_count, right: r.correct_count })),
  ];
  return list.filter((w) => w.es).sort((a, b) => b.wrong - a.wrong).slice(0, 5);
}

// Что учит ребёнок: испанский ('es') или валенсийский ('va'). Прогресс по языкам отдельный.
export async function updateCourse(studentId, course) {
  const { error } = await supabase.from('students').update({ course }).eq('id', studentId);
  if (error) throw new Error(tr('Не получилось сменить язык. Проверь интернет.'));
}

// Смена класса ученика (1º ESO / 2º ESO).
export async function updateGrade(studentId, grade) {
  const { error } = await supabase.from('students').update({ grade }).eq('id', studentId);
  if (error) throw error;
}

// Слова, которые пора повторить (умное повторение): обычные и свои. Не больше 15 за раз.
export async function loadDueWords(studentId, course = 'es') {
  const { data } = await supabase.from('progress').select('word_id, due_at, words(id, es, ru, en, ar, teacher, course, topics(subject_code))')
    .eq('student_id', studentId).lte('due_at', new Date().toISOString()).order('due_at').limit(40);
  // Повторяем только слова текущего курса (испанский и валенсийский — отдельно).
  return (data || []).filter((r) => r.words && wordInCourse(r.words, r.words.topics?.subject_code, course)).slice(0, 15).map(({ words: w }) => ({
    id: w.id, es: w.es, ru: w.ru, en: w.en, ar: w.ar, teacher: w.teacher, lang: langFor(w.topics?.subject_code, course),
  }));
}

// Удаление аккаунта родителя вместе со всеми данными детей.
export async function deleteAccount() {
  const { data, error } = await supabase.functions.invoke('delete-account', { body: {} });
  if (error || !data?.ok) throw new Error(tr('Не получилось удалить аккаунт. Попробуйте позже.'));
  await supabase.auth.signOut();
}

// ----- Друзья (по коду; общение — только готовыми реакциями) -----
export const CHEERS = {
  hola: '👋 ¡Hola!',
  animo: '💪 ¡Ánimo!',
  bravo: '👏 ¡Bravo!',
  fuego: '🔥 ¡Qué racha!',
  genial: '⭐ ¡Genial!',
  vamos: '🚀 ¡Vamos!',
  gracias: '🙏 ¡Gracias!',
  chocala: '✋ ¡Choca esos cinco!',
};

const FRIEND_ERRORS = {
  'not found': 'Такого кода нет. Проверь буквы и цифры.',
  self: 'Это твой собственный код 🙂',
  already: 'Заявка уже отправлена или вы уже друзья.',
  'too many': 'На сегодня хватит — попробуй завтра.',
  'friends disabled': 'Друзья выключены в настройках для взрослых.',
  'not friends': 'Вы больше не друзья.',
};
const friendError = (e) => new Error(tr(FRIEND_ERRORS[e?.message]) || tr('Не получилось. Попробуй ещё раз.'));

export async function myFriendCode(studentId) {
  const { data, error } = await supabase.rpc('my_friend_code', { p_student: studentId });
  if (error) throw friendError(error);
  return data;
}
export async function addFriend(studentId, code) {
  const { data, error } = await supabase.rpc('add_friend', { p_student: studentId, p_code: code });
  if (error) throw friendError(error);
  return data;
}
export async function friendAction(studentId, otherId, action) {
  const { error } = await supabase.rpc('friend_action', { p_student: studentId, p_other: otherId, p_action: action });
  if (error) throw friendError(error);
}
// ----- Лига друзей (миграция 035) -----
// ----- «Что проходим в школе» (миграция 037) -----
export async function loadCurrentTopics(studentId) {
  const { data, error } = await supabase.rpc('get_current_topics', { p_student: studentId });
  if (error) return null;
  return data || {};
}
export async function saveCurrentTopic(studentId, subjectCode, topicId) {
  const { error } = await supabase.rpc('set_current_topic', { p_student: studentId, p_subject: subjectCode, p_topic: topicId });
  if (error) throw new Error(tr('Не получилось сохранить тему. Проверь интернет.'));
}

// Профиль друга из лиги (или свой): ник, аватар, уровень, очки за неделю, вещи.
export async function loadFriendProfile(studentId, otherId) {
  const { data, error } = await supabase.rpc('friend_profile', { p_student: studentId, p_other: otherId });
  if (error) throw new Error(error.message.includes('not friends') ? tr('Профиль видят только друзья.') : tr('Не получилось открыть профиль. Проверь интернет.'));
  return data;
}

export async function loadLeague(studentId) {
  const { data, error } = await supabase.rpc('league_status', { p_student: studentId });
  if (error) return null;
  return data;
}
// Задания дня (040): три задания с наградами, за все три — сундук за урок.
export async function loadQuests(studentId) {
  const { data, error } = await supabase.rpc('daily_quests', { p_student: studentId });
  if (error) return null;
  return data;
}
export async function claimQuest(studentId, questId) {
  const { data, error } = await supabase.rpc('claim_quest', { p_student: studentId, p_quest: questId });
  if (error) throw new Error(tr('Не получилось забрать награду. Попробуй ещё раз.'));
  return data;
}
// После урока: «лучше, чем N% учеников» (или своих прошлых дней). null — нечего показать.
export async function loadCompareToday(studentId) {
  const { data, error } = await supabase.rpc('compare_today', { p_student: studentId });
  if (error) return null;
  return data || null;
}
// После урока: список фактов об успехах (lesson_facts), один из них показывает Ками.
export async function loadLessonFacts(studentId) {
  const { data, error } = await supabase.rpc('lesson_facts', { p_student: studentId });
  if (error) return null;
  return data;
}
// Итоги года (с 1 декабря по 31 января; статистика по 30 ноября).
export async function loadYearReview(studentId) {
  const { data, error } = await supabase.rpc('year_review', { p_student: studentId });
  if (error) return null;
  return data;
}

// Повышенный шанс вещи в сундуке за урок: 'new' (новичок) | 'back' (вернулся) | null.
export async function loadChestBoost(studentId) {
  const { data, error } = await supabase.rpc('chest_boost', { p_student: studentId });
  if (error) return null;
  return data || null;
}

export async function claimLeagueReward(studentId) {
  const { data, error } = await supabase.rpc('claim_league_reward', { p_student: studentId });
  if (error) throw new Error(tr('Не получилось забрать награду. Попробуй ещё раз.'));
  return data;
}

export async function listFriends(studentId) {
  const { data, error } = await supabase.rpc('list_friends', { p_student: studentId });
  if (error) throw friendError(error);
  return data || [];
}
export async function sendCheer(studentId, friendId, cheer) {
  const { error } = await supabase.rpc('send_cheer', { p_student: studentId, p_friend: friendId, p_cheer: cheer });
  if (error) throw friendError(error);
}
export async function myCheers(studentId, markSeen = false) {
  const { data, error } = await supabase.rpc('my_cheers', { p_student: studentId, p_mark_seen: markSeen });
  if (error) return [];
  return data || [];
}
export async function setFriendsEnabled(studentId, on) {
  const { error } = await supabase.from('students').update({ friends_enabled: on }).eq('id', studentId);
  if (error) throw new Error(tr('Не получилось сохранить.'));
}

// ----- Контрольные -----
export async function loadExams(studentId) {
  const from = new Date();
  from.setDate(from.getDate() - 3);
  const { data } = await supabase.from('exams').select('id, subject_code, topic_ids, exam_date, best_score')
    .eq('student_id', studentId).gte('exam_date', from.toISOString().slice(0, 10)).order('exam_date');
  return data || [];
}
export async function createExam(studentId, subjectCode, topicIds, examDate) {
  const { data, error } = await supabase.from('exams')
    .insert({ student_id: studentId, subject_code: subjectCode, topic_ids: topicIds, exam_date: examDate })
    .select('id, subject_code, topic_ids, exam_date, best_score').single();
  if (error) throw new Error(tr('Не получилось сохранить контрольную. Попробуй ещё раз.'));
  return data;
}
export async function deleteExam(examId) {
  const { error } = await supabase.from('exams').delete().eq('id', examId);
  if (error) throw new Error(tr('Не получилось удалить.'));
}
export async function saveExamScore(examId, score) {
  const { data } = await supabase.rpc('save_exam_score', { p_exam: examId, p_score: score });
  return data;
}

// ----- Еженедельный отчёт на почту (Плюс) -----
export async function loadWeeklyEmail() {
  const { data } = await supabase.from('report_prefs').select('weekly_email').maybeSingle();
  return data ? !!data.weekly_email : true;
}

export async function setWeeklyEmail(on) {
  const { error } = await supabase.rpc('set_weekly_email', { p_on: on });
  if (error) throw new Error(tr('Не получилось сохранить.'));
}
