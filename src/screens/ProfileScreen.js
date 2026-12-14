// Профиль: аватар, фон, цвет Ками, учёба, звук, напоминания, подписка и раздел для взрослых.
import CoinBalance, { coinRow } from '../components/CoinBalance';
import { useEffect, useRef, useState } from 'react';
import { RefreshControl, ScrollView, View, Text, Pressable, Switch, StyleSheet } from 'react-native';
import Kami from '../components/Kami';
import ItemPage from '../components/ItemPage';
import { MapScenery, WORLDS } from '../components/MapScenery';
import UserAvatar from '../components/UserAvatar';
import ParentalGate from '../components/ParentalGate';
import { Button, Card } from '../components/ui';
import { Flame } from '../components/icons';
import { colors, radius, ink, line, registerStyles, surf, THEMES } from '../theme';
import { GRADES } from '../data/content';
import { deleteAccount, loadWeeklyEmail, setWeeklyEmail } from '../lib/api';
import { PLUS_ENABLED, SUPPORT_EMAIL } from '../config';
import { speak, setVoiceSpeed } from '../lib/speech';
import { tr, itemTitle, UI_LANGS, uiLangFor, setLang } from '../i18n';

const DEFAULTS = new Set(['color-green', 'avatar-person', 'bg-default']);
const GOALS = [5, 10, 15, 20, 30];

function Chips({ options, value, onChange }) {
  return (
    <View style={styles.chips}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            onPress={() => !active && onChange(o.value)}
            style={[styles.chip, active && styles.chipActive]}
          >
            <Text style={[styles.chipText, active && styles.chipTextActive]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function SwitchRow({ title, note, value, onChange }) {
  return (
    <View style={styles.switchRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.body}>{title}</Text>
        {!!note && <Text style={styles.small}>{note}</Text>}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.greenBar, false: '#C9D0CB' }}
        thumbColor="#FFFFFF"
        accessibilityLabel={title}
      />
    </View>
  );
}

export default function ProfileScreen({
  world = 'meadow', worldOwned, onOpenYearReview,
  student, plan, shop, kamiColor, streak, todayDone, learnedTotal,
  prefs, onSavePrefs, onEquip, onChangeGrade, onChangeCourse, onUpdateStudent,
  reminders, remindersSupported, onToggleReminders,
  onOpenPlus, onOpenPrivacy, onOpenParent, onOpenProgress, onOpenShop, onOpenFriends, onToggleFriends, onSignOut, refreshing, onRefresh,
  kids = [], onSwitchKid, onAddKid,
}) {
  const [error, setError] = useState('');
  const [adult, setAdult] = useState('closed'); // closed | gate | open
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [weeklyEmail, setWeekly] = useState(true);
  const [restart, setRestart] = useState(false);
  const [page, setPage] = useState(null); // открытая страница предмета
  const [themeNote, setThemeNote] = useState(null); // нажали на тему с Плюсом без Плюса
  useEffect(() => {
    if (adult === 'open' && plan?.plus) loadWeeklyEmail().then(setWeekly).catch(() => {});
  }, [adult, plan?.plus]);

  const items = shop?.items || [];
  const owns = (id) => DEFAULTS.has(id) || shop?.owned?.has(id);
  const ownedOf = (kind) => items.filter((i) => i.kind === kind && owns(i.id));
  const valueOf = (id) => items.find((i) => i.id === id)?.value;
  const avatarValue = valueOf(student.avatar) || 'person';
  // В сетке сначала 8 вещей (надетая — всегда видна), остальные — по кнопке «Показать все».
  const [expanded, setExpanded] = useState({});
  const wornId = { avatar: student.avatar, bg: student.bg, color: student.kami_color, hat: student.hat };
  function limit(list, kind) {
    if (expanded[kind] || list.length <= 8) return list;
    const first = list.slice(0, 8);
    const worn = list.find((i) => i.id === wornId[kind]);
    return worn && !first.includes(worn) ? [worn, ...first.slice(0, 7)] : first;
  }
  function moreButton(kind) {
    const n = ownedOf(kind).length;
    if (n <= 8) return null;
    return (
      <Text style={styles.showAll} accessibilityRole="button" onPress={() => setExpanded((e) => ({ ...e, [kind]: !e[kind] }))}>
        {expanded[kind] ? tr('Свернуть') : tr('Показать все ({0})', n)}
      </Text>
    );
  }

  // Одно нажатие — надеть, двойное (второе быстрее 300 мс, как в Instagram/Telegram) — только открыть
  // страницу предмета. Поэтому одиночное нажатие срабатывает через 300 мс, если второго не было.
  const tapTimer = useRef(null);
  const tapId = useRef(null);
  useEffect(() => () => clearTimeout(tapTimer.current), []);
  function tapItem(i, worn) {
    if (tapTimer.current && tapId.current === i.id) {
      clearTimeout(tapTimer.current);
      tapTimer.current = null;
      setPage(i);
      return;
    }
    clearTimeout(tapTimer.current);
    tapId.current = i.id;
    tapTimer.current = setTimeout(() => {
      tapTimer.current = null;
      if (!worn) act(() => onEquip(i.id));
    }, 300);
  }

  async function act(fn) {
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e.message);
    }
  }

  async function onDelete() {
    setDeleting(true);
    try {
      await deleteAccount();
    } catch (e) {
      setError(e.message);
      setDeleting(false);
    }
  }

  const planLine = !plan.plus
    ? null
    : plan.source === 'free_period'
      ? tr('Плюс бесплатно до {0}', new Date(plan.expiresAt).toLocaleDateString('ru-RU'))
    : plan.source === 'trial'
      ? tr('Пробный Плюс до {0}', new Date(plan.expiresAt).toLocaleDateString('ru-RU'))
    : plan.source === 'coins'
      ? tr('Плюс за монеты до {0}', new Date(plan.expiresAt).toLocaleDateString('ru-RU'))
      : tr('Ками Плюс');

  return (
    <ScrollView
      contentContainerStyle={styles.wrap}
      refreshControl={<RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.green} />}
    >
      {/* Шапка */}
      <View style={styles.head}>
        <View style={{ position: 'absolute', top: 0, right: 0 }}><CoinBalance /></View>
        <UserAvatar value={avatarValue} size={92} kamiColor={kamiColor} />
        <Text style={styles.h1}>{student.nickname}</Text>
        <View style={styles.headStats}>
          <Text style={styles.small}>{student.grade} · </Text>
          <Flame size={14} color={todayDone ? '#E8833A' : '#A3ABB5'} />
          <Text style={styles.small}>{' '}{tr('{0} · {1} слов', streak, learnedTotal)}</Text>
        </View>
        {!!planLine && <Text style={styles.plusBadge}>{planLine}</Text>}
      </View>

      {/* Подписка */}
      {PLUS_ENABLED && (
        <Pressable accessibilityRole="button" onPress={onOpenPlus} style={[styles.plus, plan.plus && styles.plusActive]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.plusTitle}>✨ {plan.plus && plan.source !== 'free_period' ? planLine : tr('Ками Плюс')}</Text>
            <Text style={styles.small}>
              {plan.source === 'free_period'
                ? tr('Сейчас бесплатно для всех. Магазин, сундуки, контрольные, подробные отчёты — тарифы и подписка здесь.')
                : plan.plus ? tr('Магазин, сундуки и подробные отчёты открыты.') : plan.trialUsed ? tr('Магазин, сундуки, контрольные и подробные отчёты.') : tr('Попробуй 3 дня бесплатно: магазин, сундуки, контрольные и отчёты.')}
            </Text>
          </View>
          <Text style={styles.plusArrow}>›</Text>
        </Pressable>
      )}
      {!!error && <Text style={styles.error}>{error}</Text>}

      {onOpenProgress && (
        <Pressable accessibilityRole="button" onPress={onOpenProgress} style={styles.friends}>
          <Text style={styles.friendsIcon}>📈</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.friendsTitle}>{tr('Мои успехи')}</Text>
            <Text style={styles.small}>{tr('Серия, выученные слова, готовность к контрольным')}</Text>
          </View>
          <Text style={styles.plusArrow}>›</Text>
        </Pressable>
      )}

      {student.friends_enabled && (
        <Pressable accessibilityRole="button" onPress={onOpenFriends} style={styles.friends}>
          <Text style={styles.friendsIcon}>👋</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.friendsTitle}>{tr('Друзья')}</Text>
            <Text style={styles.small}>{tr('Добавляй одноклассников по коду и подбадривай их')}</Text>
          </View>
          <Text style={styles.plusArrow}>›</Text>
        </Pressable>
      )}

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

      {/* Стиль */}
      <Text style={styles.pickHint}>{tr('Нажми — наденешь. Нажми дважды или удерживай — увидишь цену и когда вещь была в магазине.')}</Text>
      <Text style={styles.h2}>{tr('Аватар')}</Text>
      <View style={styles.grid}>
        {limit(ownedOf('avatar'), 'avatar').map((i) => {
          const worn = student.avatar === i.id;
          return (
            <Pressable
              key={i.id}
              accessibilityRole="button"
              accessibilityLabel={tr('Аватар {0}', itemTitle(i))}
              accessibilityState={{ selected: worn }}
              onPress={() => tapItem(i, worn)}
              onLongPress={() => { clearTimeout(tapTimer.current); tapTimer.current = null; setPage(i); }}
              accessibilityHint={tr('Надеть. Удерживай — откроется страница предмета')}
              style={[styles.pick, worn && styles.pickActive]}
            >
              <UserAvatar value={i.value} size={56} kamiColor={kamiColor} />
            </Pressable>
          );
        })}
        <Pressable accessibilityRole="button" onPress={onOpenShop} style={[styles.pick, styles.more]}>
          <Text style={styles.moreText}>{tr('+ ещё{0}в магазине', '\n')}</Text>
        </Pressable>
      </View>
      {moreButton('avatar')}


      <Text style={styles.h2}>{tr('Цвет Ками')}</Text>
      <View style={styles.grid}>
        {limit(ownedOf('color'), 'color').map((i) => {
          const worn = student.kami_color === i.id;
          return (
            <Pressable
              key={i.id}
              accessibilityRole="button"
              accessibilityLabel={itemTitle(i)}
              accessibilityState={{ selected: worn }}
              onPress={() => tapItem(i, worn)}
              onLongPress={() => { clearTimeout(tapTimer.current); tapTimer.current = null; setPage(i); }}
              accessibilityHint={tr('Надеть. Удерживай — откроется страница предмета')}
              style={[styles.pick, worn && styles.pickActive]}
            >
              <Kami size={56} color={i.value} />
            </Pressable>
          );
        })}
      </View>
      {moreButton('color')}

      {/* Головной убор: купленные в магазине + «Без головного убора». */}
      <Text style={styles.h2}>{tr('Головной убор')}</Text>
      <View style={styles.grid}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr('Без головного убора')}
          accessibilityState={{ selected: !student.hat }}
          onPress={() => student.hat && act(() => onEquip('hat-off'))}
          style={[styles.pick, !student.hat && styles.pickActive]}
        >
          <Kami size={56} color={kamiColor} hat={null} />
        </Pressable>
        {limit(ownedOf('hat'), 'hat').map((i) => {
          const worn = student.hat === i.id;
          return (
            <Pressable
              key={i.id}
              accessibilityRole="button"
              accessibilityLabel={itemTitle(i)}
              accessibilityState={{ selected: worn }}
              onPress={() => tapItem(i, worn)}
              onLongPress={() => { clearTimeout(tapTimer.current); tapTimer.current = null; setPage(i); }}
              accessibilityHint={tr('Надеть. Удерживай — откроется страница предмета')}
              style={[styles.pick, worn && styles.pickActive]}
            >
              <Kami size={56} color={kamiColor} hat={i.value} />
            </Pressable>
          );
        })}
      </View>
      {moreButton('hat')}
      {!!onOpenShop && (
        <Pressable accessibilityRole="button" onPress={onOpenShop} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
          <Text style={styles.worldMore}>{ownedOf('hat').length ? tr('Больше головных уборов — в магазине ›') : tr('Головные уборы продаются в магазине ›')}</Text>
        </Pressable>
      )}

      {/* Учёба */}
      <Text style={styles.h2}>{tr('Учёба')}</Text>
      <Card style={{ gap: 14 }}>
        {/* Что учим: испанский или валенсийский (14 дек). Прогресс у каждого языка свой. */}
        {!!onChangeCourse && (
          <View style={{ gap: 8 }}>
            <Text style={styles.body}>{tr('Что учим')}</Text>
            <Chips
              options={[{ value: 'es', label: tr('🇪🇸 Испанский') }, { value: 'va', label: tr('🟨🟥 Валенсийский') }]}
              value={student.course === 'va' ? 'va' : 'es'}
              onChange={(c) => act(() => onChangeCourse(c))}
            />
            <Text style={styles.small}>{tr('Слова всех предметов будут на этом языке. Прогресс у каждого языка свой — переключаться можно в любой момент.')}</Text>
          </View>
        )}
        <View style={{ gap: 8 }}>
          <Text style={styles.body}>{tr('Класс')}</Text>
          <Chips options={GRADES.map((g) => ({ value: g, label: g }))} value={student.grade} onChange={(g) => act(() => onChangeGrade(g))} />
        </View>
        <View style={{ gap: 8 }}>
          <Text style={styles.body}>{tr('Цель дня — слов')}</Text>
          <Chips options={GOALS.map((g) => ({ value: g, label: String(g) }))} value={student.daily_goal} onChange={(g) => act(() => onUpdateStudent({ daily_goal: g }))} />
        </View>
        <View style={{ gap: 8 }}>
          <Text style={styles.body}>{tr('Язык')}</Text>
          <Chips
            options={UI_LANGS.map((l) => ({ value: l.code, label: l.label }))}
            value={uiLangFor(student.native_lang)}
            onChange={(l) => act(async () => {
              await onUpdateStudent({ native_lang: l });
              setRestart(setLang(l));
            })}
          />
          <Text style={styles.small}>{tr('Язык приложения, переводов слов и объяснений заданий.')}</Text>
          {restart && <Text style={styles.small}>{tr('Закрой и снова открой приложение, чтобы экран перевернулся справа налево.')}</Text>}
        </View>
      </Card>

      {/* Оформление: светлое / тёмное / как в телефоне + цветовая тема (часть — с Плюсом), как в Tutto */}
      <Text style={styles.h2}>{tr('Оформление')}</Text>
      <Card style={{ gap: 12 }}>
        <View style={{ gap: 8 }}>
          <Text style={styles.body}>{tr('Тёмный режим')}</Text>
          <Chips
            options={[
              { value: 'system', label: tr('Как в телефоне') },
              { value: 'light', label: tr('Светлый') },
              { value: 'dark', label: tr('Тёмный') },
            ]}
            value={prefs.themeMode || 'system'}
            onChange={(v) => onSavePrefs({ ...prefs, themeMode: v })}
          />
        </View>
        <View style={{ gap: 8 }}>
          <Text style={styles.body}>{tr('Цвет оформления')}</Text>
          <View style={styles.themeGrid}>
            {THEMES.map((t) => {
              const locked = t.plus && !plan?.plus;
              const on = (prefs.theme || 'kami') === t.id;
              return (
                <Pressable
                  key={t.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on, disabled: locked }}
                  accessibilityLabel={`${tr(t.title)}${locked ? `, ${tr('с Ками Плюс')}` : ''}`}
                  onPress={() => (locked ? (onOpenPlus ? onOpenPlus() : setThemeNote(t.id)) : onSavePrefs({ ...prefs, theme: t.id }))}
                  style={[styles.themeItem, on && { borderColor: t.swatch }]}
                >
                  <View style={[styles.themeDot, { backgroundColor: t.swatch }]}>
                    {on && <Text style={styles.themeCheck}>✓</Text>}
                    {locked && <Text style={styles.themeLock}>🔒</Text>}
                  </View>
                  <Text style={styles.themeName} numberOfLines={1}>{tr(t.title)}</Text>
                  {t.plus && <Text style={styles.themePlus}>{tr('Плюс')}</Text>}
                </Pressable>
              );
            })}
          </View>
          {!!themeNote && <Text style={styles.small}>{tr('Тема «{0}» — с Ками Плюс.', tr(THEMES.find((x) => x.id === themeNote)?.title || ''))}</Text>}
        </View>
      </Card>

      {/* Звук */}
      <Text style={styles.h2}>{tr('Звук и упражнения')}</Text>
      <Card style={{ gap: 14 }}>
        <SwitchRow title={tr('Озвучивать новые слова')} note={tr('Ками сам произносит слово на карточке')} value={prefs.autoplay} onChange={(v) => onSavePrefs({ ...prefs, autoplay: v })} />
        <SwitchRow title={tr('Звуки ответов')} note={tr('Звонкий сигнал за верный ответ, мягкий — за ошибку')} value={prefs.sfx !== false} onChange={(v) => onSavePrefs({ ...prefs, sfx: v })} />
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>{tr('Скорость голоса учителя')}</Text>
          <Chips
            options={[{ value: 'normal', label: tr('1× Обычно') }, { value: 'slow', label: tr('🐢 Чуть медленнее') }, { value: 'verySlow', label: tr('🐌 Очень медленно') }]}
            value={prefs.voiceSpeed || 'normal'}
            onChange={(v) => { onSavePrefs({ ...prefs, voiceSpeed: v }); setVoiceSpeed(v); speak(tr('Hola, ¿qué tal?')); }}
          />
          <Text style={styles.small}>{tr('«Очень медленно» — каждое слово тянется, чтобы расслышать все звуки. Менять можно и прямо в уроке.')}</Text>
        </View>
        <SwitchRow title={tr('Упражнения «Скажи вслух»')} note={tr('Выключи, если занимаешься там, где нельзя говорить')} value={prefs.speaking} onChange={(v) => onSavePrefs({ ...prefs, speaking: v })} />
        <View style={{ gap: 8, paddingVertical: 6 }}>
          <Text style={styles.worldTitle}>{tr('Мир карты тем')}</Text>
          {!!onOpenShop && (
            <Pressable accessibilityRole="button" onPress={onOpenShop} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
              <Text style={styles.worldMore}>{tr('Больше миров — в магазине ›')}</Text>
            </Pressable>
          )}
          <View style={styles.worlds}>
            {[
              ...WORLDS.filter((w) => w.free).map((w) => ({ value: w.id, title: tr(w.title) })),
              ...(shop?.items || []).filter((i) => i.kind === 'world' && worldOwned?.(i.value)).map((i) => ({ value: i.value, title: itemTitle(i) })),
            ].map((w) => {
              const on = world === w.value;
              return (
                <Pressable
                  key={w.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={w.title}
                  onPress={() => onSavePrefs({ ...prefs, world: w.value })}
                  style={[styles.world, on && styles.worldOn]}
                >
                  <View style={styles.worldPic}>
                    <MapScenery width={96} height={64} points={[]} kind={w.value} dark={false} seed={7} preview />
                  </View>
                  <Text style={[styles.worldName, on && { color: colors.greenDark }]} numberOfLines={2}>{on ? '✓ ' : ''}{w.title}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <SwitchRow title={tr('Снежинки зимой')} note={tr('С 1 декабря по 10 января на всех экранах падает снег')} value={prefs.snow !== false} onChange={(v) => onSavePrefs({ ...prefs, snow: v })} />
        <SwitchRow title={tr('Зимняя карта тем')} note={tr('Зимой поляна в снегу: ёлки и сугробы')} value={prefs.winterMap !== false} onChange={(v) => onSavePrefs({ ...prefs, winterMap: v })} />
        {remindersSupported && (
          <SwitchRow title={tr('Напоминание в 19:00')} note={tr('С уроками на завтра и фактом дня')} value={reminders} onChange={onToggleReminders} />
        )}
      </Card>


      {/* Для взрослых */}
      <Text style={styles.h2}>{tr('Для взрослых')}</Text>
      {adult === 'closed' && (
        <Card style={{ gap: 8 }}>
          <Text style={styles.small}>{tr('Выход из аккаунта, удаление аккаунта и политика конфиденциальности.')}</Text>
          <Button title={tr('Открыть')} variant="secondary" onPress={() => setAdult('gate')} />
        </Card>
      )}
      {adult === 'gate' && <ParentalGate onPass={() => setAdult('open')} onCancel={() => setAdult('closed')} />}
      {adult === 'open' && (
        <Card style={{ gap: 10 }}>
          {onOpenParent && <Button title={tr('Как дела у ребёнка')} onPress={onOpenParent} />}
          {/* Дети в аккаунте: до 3. На каждом телефоне можно выбрать, кто занимается. */}
          <View style={{ gap: 8 }}>
            <Text style={styles.label}>{tr('Дети в аккаунте')}</Text>
            {kids.map((k) => {
              const me = k.id === student.id;
              return (
                <Pressable
                  key={k.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: me }}
                  disabled={me}
                  onPress={() => act(() => onSwitchKid(k.id))}
                  style={[styles.kidRow, me && styles.kidRowMe]}
                >
                  <Text style={styles.kidName} numberOfLines={1}>{k.nickname} <Text style={styles.small}>· {k.grade}</Text></Text>
                  <Text style={me ? styles.kidMe : styles.kidSwitch}>{me ? tr('Сейчас занимается') : tr('Переключить ›')}</Text>
                </Pressable>
              );
            })}
            {!!onAddKid && <Button title={tr('+ Добавить ребёнка')} variant="secondary" onPress={onAddKid} />}
            <Text style={styles.small}>{tr('До 3 детей. Обычный Ками Плюс — для первого ребёнка, семейный — для всех.')}</Text>
          </View>
          {PLUS_ENABLED && (
            <SwitchRow
              title={tr('Отчёт на почту')}
              note={plan?.plus
                ? tr('Раз в неделю: сколько занимался, новые и трудные слова, ближайшие контрольные.')
                : tr('Еженедельный отчёт на почту родителя входит в Ками Плюс.')}
              value={!!plan?.plus && weeklyEmail}
              onChange={(v) => {
                if (!plan?.plus) { onOpenPlus?.(); return; }
                setWeekly(v);
                act(async () => { try { await setWeeklyEmail(v); } catch (e) { setWeekly(!v); throw e; } });
              }}
            />
          )}
          <SwitchRow
            title={tr('Разрешить друзей')}
            note={tr('Добавление по коду и готовые реакции. Сообщений писать нельзя.')}
            value={!!student.friends_enabled}
            onChange={(v) => act(() => onToggleFriends(v))}
          />
          <Button title={tr('Выйти из аккаунта')} variant="secondary" onPress={onSignOut} />
          <Text style={styles.link} accessibilityRole="link" onPress={onOpenPrivacy}>{tr('Политика конфиденциальности')}</Text>
          {!!SUPPORT_EMAIL && <Text style={styles.small}>{tr('Поддержка: {0}', SUPPORT_EMAIL)}</Text>}
          {!confirmDelete ? (
            <Text style={styles.danger} accessibilityRole="button" onPress={() => setConfirmDelete(true)}>{tr('Удалить аккаунт')}</Text>
          ) : (
            <View style={{ gap: 10 }}>
              <Text style={styles.body}>{tr('Удалить аккаунт и все данные ребёнка: прогресс, серию, монеты, покупки, расписание? Это нельзя отменить.')}</Text>
              <Button title={deleting ? tr('Удаляем…') : tr('Да, удалить навсегда')} onPress={onDelete} disabled={deleting} />
              <Button title={tr('Отмена')} variant="secondary" onPress={() => setConfirmDelete(false)} disabled={deleting} />
            </View>
          )}
          <Text accessibilityRole="button" style={styles.link} onPress={() => { setAdult('closed'); setConfirmDelete(false); }}>{tr('Закрыть')}</Text>
        </Card>
      )}
      {!!page && (
        <ItemPage
          item={page}
          kamiColor={kamiColor}
          isDefault={DEFAULTS.has(page.id)}
          worn={wornId[page.kind] === page.id}
          onEquip={(id) => onEquip(id)}
          onClose={() => setPage(null)}
        />
      )}
    </ScrollView>
  );
}

let styles;
registerStyles(() => {
  styles = StyleSheet.create({
  kidRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  kidRowMe: { borderWidth: 2, borderColor: colors.green },
  kidName: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  kidMe: { fontSize: 13, fontWeight: '700', color: colors.green },
  kidSwitch: { fontSize: 13, fontWeight: '700', color: colors.muted },
  themeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  themeItem: { width: '23%', minWidth: 70, alignItems: 'center', gap: 4, paddingVertical: 8, borderRadius: radius.md, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.card },
  themeDot: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  themeCheck: { color: '#FFFFFF', fontSize: 17, fontWeight: '900' },
  themeLock: { fontSize: 14 },
  themeName: { fontSize: 12, fontWeight: '700', color: colors.text },
  themePlus: { fontSize: 10, fontWeight: '800', color: colors.muted },
  pickHint: { fontSize: 13, color: colors.muted, marginTop: 4 },
  wrap: { padding: 20, gap: 12 },
  head: { alignItems: 'center', gap: 6, paddingVertical: 8 },
  h1: { fontSize: 24, fontWeight: '800', color: colors.text },
  h2: { fontSize: 18, fontWeight: '700', color: colors.text, marginTop: 8 },
  body: { fontSize: 15, color: colors.text },
  small: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  error: { fontSize: 14, color: colors.danger, textAlign: 'center' },
  headStats: { flexDirection: 'row', alignItems: 'center' },
  plusBadge: { fontSize: 13, fontWeight: '800', color: ink('#6B3FB8'), backgroundColor: surf('#F3ECFC'), paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  showAll: { fontSize: 14, fontWeight: '700', color: colors.green, paddingVertical: 4 },
  pick: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  pickActive: { borderColor: colors.green, borderWidth: 3 },
  more: { borderColor: line('#C9D0CB'), borderStyle: 'dashed', borderWidth: 1.5, backgroundColor: colors.card },
  moreText: { fontSize: 12, fontWeight: '700', color: colors.green, textAlign: 'center' },
  swatchWrap: { width: 96, alignItems: 'center', gap: 4, borderRadius: radius.md, borderWidth: 2, borderColor: 'transparent', padding: 2 },
  swatch: { width: 88, height: 56, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  swatchText: { fontSize: 12, fontWeight: '700', color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  label: { fontSize: 15, fontWeight: '700', color: colors.text },
  chip: { minHeight: 40, minWidth: 48, paddingHorizontal: 14, borderRadius: radius.md, borderWidth: 1.5, borderColor: line('#C9D0CB'), alignItems: 'center', justifyContent: 'center' },
  chipActive: { borderColor: colors.green, backgroundColor: colors.greenLight },
  chipText: { fontSize: 14, color: colors.text },
  chipTextActive: { color: colors.greenDark, fontWeight: '700' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  friends: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.green, backgroundColor: colors.greenLight },
  friendsIcon: { fontSize: 26 },
  friendsTitle: { fontSize: 16, fontWeight: '800', color: colors.greenDark },
  plus: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: radius.lg, borderWidth: 1.5, borderColor: '#B07CE8', backgroundColor: surf('#F7F2FD'), marginTop: 8 },
  plusActive: { backgroundColor: surf('#F3ECFC') },
  plusTitle: { fontSize: 16, fontWeight: '800', color: ink('#6B3FB8') },
  plusArrow: { fontSize: 26, color: ink('#6B3FB8') },
  link: { fontSize: 15, fontWeight: '700', color: colors.green, paddingVertical: 12 },
  danger: { fontSize: 15, fontWeight: '700', color: colors.danger, paddingVertical: 6 },
  worldTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  worlds: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  world: { width: 100, padding: 2, borderRadius: 14, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', gap: 4, minHeight: 44 },
  worldOn: { borderColor: colors.green },
  worldPic: { width: 96, height: 64, borderRadius: 12, overflow: 'hidden' },
  worldMore: { fontSize: 14, fontWeight: '800', color: colors.green },
  worldName: { fontSize: 12, fontWeight: '700', color: colors.text, textAlign: 'center' },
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
