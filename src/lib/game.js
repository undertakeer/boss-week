/* Вся игровая арифметика. Чистые функции без React и сети, поэтому
   покрыты модульными проверками (units.mjs). Состояние игры не хранится
   отдельно: всё выводится из отметок (hits), недель (weeks) и покупок —
   так экран не может разойтись с базой. */
import { addDays, dayStartMs, daysBetween, isoWeekday, localDay, localHM, weekEndMs, weekStartOf } from "./time";
import { bossForTier } from "./bosses";

export const MAX_MULT = 4;          // потолок суммарного множителя
export const COMBO_STEP = 0.1;      // +10% урона за каждый день серии
export const COMBO_CAP = 5;         // максимум ×1.5
export const QUEST_MULT = 1.5;
export const QUEST_SIZE = 3;
export const QUEST_COINS = 10;
export const DOUBLE_MULT = 2;
export const OVERHEAL = 0.5;        // босс может отхилиться выше максимума на 50%
export const PRICES = { shield: 40, double: 60, freeze: 30 };

export const DEFAULT_CRIT_RULES = [
  { id: "early", type: "before", hour: 9, mult: 2, actionId: null, on: true },
];

const round2 = (x) => Math.round(x * 100) / 100;
const isGood = (h) => h.kind === "good";
/** Сколько отметка весит для итога дня: удар в плюс, слабость в минус (щит обнуляет) */
export const signed = (h) => (isGood(h) ? h.amount : h.shielded ? 0 : -h.amount);

/* ───────────────────────── дни и серия ───────────────────────── */

/** day → { dmg, heal, net, count } */
export function dayTotals(hits) {
  const map = new Map();
  for (const h of hits) {
    let t = map.get(h.day);
    if (!t) map.set(h.day, (t = { dmg: 0, heal: 0, net: 0, count: 0 }));
    if (isGood(h)) t.dmg += h.amount;
    else if (!h.shielded) t.heal += h.amount;
    t.count++;
    t.net = t.dmg - t.heal;
  }
  return map;
}

/**
 * Серия дней подряд с положительным итогом.
 * Заморозка спасает серию в провальный день; купленная сегодня может
 * спасти и вчерашний. Сегодняшний день ещё не провален, пока не кончился.
 */
export function streakInfo(hits, purchases, today) {
  const totals = dayTotals(hits);
  const freezes = purchases
    .filter((p) => p.kind === "freeze")
    .map((p) => addDays(p.day, -1))
    .sort();
  const days = [...totals.keys()].sort();
  let run = 0;
  let best = 0;
  let used = 0;
  const frozen = new Set();
  const yesterday = addDays(today, -1);

  if (days.length && days[0] <= yesterday) {
    for (let d = days[0]; d <= yesterday; d = addDays(d, 1)) {
      const net = totals.get(d)?.net ?? 0;
      if (net > 0) {
        run++;
      } else {
        const available = freezes.filter((f) => f <= d).length - used;
        if (run > 0 && available > 0) {
          used++;
          frozen.add(d);
        } else {
          run = 0;
        }
      }
      best = Math.max(best, run);
    }
  }
  const before = run;
  const todayNet = totals.get(today)?.net ?? 0;
  const current = todayNet > 0 ? before + 1 : before;
  return { before, current, best: Math.max(best, current), frozen, freezesLeft: freezes.length - used };
}

export function comboMult(streakBefore) {
  return round2(1 + COMBO_STEP * Math.min(Math.max(0, streakBefore), COMBO_CAP));
}

/* ───────────────────────── криты ───────────────────────── */

export function ruleMatches(rule, action, atMs) {
  if (!rule?.on) return false;
  if (rule.actionId && rule.actionId !== action.id) return false;
  const { h } = localHM(atMs);
  const wd = isoWeekday(localDay(atMs));
  switch (rule.type) {
    case "before": return h < rule.hour;
    case "after": return h >= rule.hour;
    case "weekend": return wd >= 6;
    case "days": return (rule.days || []).includes(wd);
    default: return false;
  }
}

/** Сработавшие правила не перемножаются — берётся самый сильный */
export function critFor(rules, action, atMs) {
  let best = null;
  for (const r of rules || []) {
    if (ruleMatches(r, action, atMs) && (!best || r.mult > best.mult)) best = r;
  }
  return best;
}

export function ruleLabel(rule, actions = []) {
  const who = rule.actionId ? actions.find((a) => a.id === rule.actionId)?.title || "удалённое действие" : "любое действие";
  const days = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
  const when =
    rule.type === "before" ? `до ${rule.hour}:00`
    : rule.type === "after" ? `после ${rule.hour}:00`
    : rule.type === "weekend" ? "в выходные"
    : (rule.days || []).length ? (rule.days || []).slice().sort().map((d) => days[d - 1]).join(", ")
    : "ни в какой день";
  return `${who} ${when} — ×${rule.mult}`;
}

/* ───────────────────────── задание дня ───────────────────────── */

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Три хороших действия на день. Выбор детерминирован — одинаков на всех устройствах. */
export function questFor(actions, day, seed = "") {
  const pool = actions
    .filter((a) => a.kind === "good" && !a.archived)
    .map((a) => ({ id: a.id, k: hash(`${seed}:${day}:${a.id}`) }))
    .sort((a, b) => a.k - b.k || (a.id < b.id ? -1 : 1));
  return pool.slice(0, QUEST_SIZE).map((x) => x.id);
}

/** Сколько заданий дня выполнено и закрыт ли день */
export function questProgress(hits, day) {
  const done = new Set(hits.filter((h) => h.day === day && h.quest).map((h) => h.action_id));
  return { done, count: done.size, complete: done.size >= QUEST_SIZE };
}

/* ───────────────────────── удар ───────────────────────── */

export function shieldsLeft(hits, purchases) {
  const bought = purchases.filter((p) => p.kind === "shield").length;
  const used = hits.filter((h) => h.shielded).length;
  return Math.max(0, bought - used);
}

export function doubleActive(purchases, day) {
  return purchases.some((p) => p.kind === "double" && p.day === day);
}

/**
 * Что получится, если отметить действие в момент atMs.
 * Возвращает поля отметки — их и пишем в базу, чтобы прошлые удары не
 * пересчитывались задним числом, когда меняются правила или очки.
 */
export function computeHit({ action, atMs, hits, purchases, actions, rules, seed, comboOn = true }) {
  const day = localDay(atMs);
  const base = Math.max(0, Math.round(action.points));
  const row = {
    action_id: action.id,
    kind: action.kind,
    title: action.title,
    emoji: action.emoji || "",
    category_id: action.category_id || null,
    base,
    at: new Date(atMs).toISOString(),
    day,
    week_start: weekStartOf(day),
    crit: false,
    quest: false,
    doubled: false,
    shielded: false,
    combo: 1,
    mult: 1,
    amount: base,
  };

  if (action.kind === "bad") {
    row.shielded = shieldsLeft(hits, purchases) > 0;
    return row;
  }

  const crit = critFor(rules, action, atMs);
  const questIds = questFor(actions, day, seed);
  const quest =
    questIds.includes(action.id) &&
    !hits.some((h) => h.day === day && h.quest && h.action_id === action.id);
  const combo = comboOn ? comboMult(streakInfo(hits, purchases, day).before) : 1;
  const doubled = doubleActive(purchases, day);

  const mult = Math.min(MAX_MULT, (crit ? crit.mult : 1) * (quest ? QUEST_MULT : 1) * combo * (doubled ? DOUBLE_MULT : 1));
  row.crit = Boolean(crit);
  row.quest = quest;
  row.combo = combo;
  row.doubled = doubled;
  row.mult = round2(mult);
  row.amount = Math.round(base * mult);
  return row;
}

/* ───────────────────────── неделя ───────────────────────── */

/**
 * Ход боя за неделю. Убитый босс остаётся мёртвым: слабости после победы
 * идут в статистику, но не воскрешают. Отхилиться выше максимума можно
 * только на OVERHEAL.
 */
export function weekFight(hits, week) {
  const list = hits
    .filter((h) => h.week_start === week.week_start)
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  const hp = week.hp;
  let dealt = 0;           // урон по боссу с учётом отхила
  let killedAt = null;
  let dmg = 0;
  let heal = 0;
  for (const h of list) {
    const s = signed(h);
    if (s > 0) dmg += s;
    else heal -= s;
    if (killedAt) continue;
    dealt = Math.max(-hp * OVERHEAL, dealt + s);
    if (dealt >= hp) {
      killedAt = h.at;
      dealt = hp;
    }
  }
  return {
    hp,
    dmg,
    heal,
    net: dmg - heal,
    left: Math.max(0, Math.round(hp - dealt)),
    killedAt,
    count: list.length,
  };
}

/** active | won | lost */
export function weekResult(week, fight, nowMs) {
  if (fight.killedAt) return "won";
  return nowMs >= weekEndMs(week.week_start) ? "lost" : "active";
}

/**
 * План на сегодня: сколько урона нужно нанести за день, чтобы добить босса
 * к концу недели, если делить оставшееся поровну на оставшиеся дни.
 * Считается от состояния на начало дня, чтобы не прыгал в течение дня.
 */
export function dailyPlan(hits, week, nowMs) {
  const today = localDay(nowMs);
  const daysLeft = Math.max(1, 7 - daysBetween(week.week_start, today));
  const before = weekFight(hits.filter((h) => h.day < today), week);
  const fight = weekFight(hits, week);
  const remainingAtStart = before.killedAt ? 0 : before.left;
  const plan = Math.ceil(remainingAtStart / daysLeft);
  const todayNet = hits
    .filter((h) => h.week_start === week.week_start && h.day === today)
    .reduce((s, h) => s + signed(h), 0);
  return {
    daysLeft,
    plan,
    todayNet,
    leftToday: Math.max(0, plan - todayNet),
    done: fight.killedAt != null || todayNet >= plan,
    endsAt: weekEndMs(week.week_start),
    timeLeft: Math.max(0, weekEndMs(week.week_start) - nowMs),
  };
}

/** Сколько дней недели доступно, если неделя началась не с понедельника */
export function daysAvailable(weekStart, today) {
  return Math.max(1, 7 - Math.max(0, daysBetween(weekStart, today)));
}

/**
 * Здоровье нового босса: средний итог за последние 4 недели (приведённый
 * к полной неделе) × коэффициент сложности. Коэффициент растёт с каждой
 * победой: 1.10 → 1.30. Резкие скачки срезаются: не больше ±30% к прошлой
 * неделе. Первая неделя — по оценке самого игрока.
 */
export function hpForNewWeek({ pastWeeks, hits, estimate, wins, weekStart, today }) {
  const days = daysAvailable(weekStart, today);
  const past = pastWeeks
    .filter((w) => w.week_start < weekStart)
    .sort((a, b) => (a.week_start < b.week_start ? 1 : -1))
    .slice(0, 4);

  let full;
  if (!past.length) {
    full = Math.max(50, Number(estimate) || 0);
  } else {
    const norm = past.map((w) => {
      const f = weekFight(hits, w);
      return (Math.max(0, f.net) / Math.max(1, w.days_total || 7)) * 7;
    });
    const avg = norm.reduce((s, x) => s + x, 0) / norm.length;
    const coef = Math.min(1.3, 1.1 + 0.02 * wins);
    full = avg * coef;
    const last = past[0];
    const lastFull = (last.hp / Math.max(1, last.days_total || 7)) * 7;
    full = Math.min(lastFull * 1.3, Math.max(lastFull * 0.7, full));
  }
  const hp = Math.max(50, Math.round((full * days) / 7 / 10) * 10);
  return { hp, days };
}

/** Новая неделя: босс, здоровье */
export function makeWeek({ weeks, hits, estimate, nowMs }) {
  const today = localDay(nowMs);
  const weekStart = weekStartOf(today);
  const past = weeks.filter((w) => w.week_start < weekStart);
  const wins = past.filter((w) => weekFight(hits, w).killedAt).length;
  const { hp, days } = hpForNewWeek({ pastWeeks: past, hits, estimate, wins, weekStart, today });
  const boss = bossForTier(wins);
  return { week_start: weekStart, hp, tier: wins, days_total: days, boss_name: boss.name };
}

/* ───────────────────────── уровень, титулы, монеты ───────────────────────── */

export const TITLES = [
  { level: 1, title: "Новобранец" },
  { level: 3, title: "Боец" },
  { level: 5, title: "Охотник на боссов" },
  { level: 8, title: "Ветеран" },
  { level: 12, title: "Гроза лени" },
  { level: 16, title: "Мастер дисциплины" },
  { level: 20, title: "Убийца боссов" },
  { level: 25, title: "Железная воля" },
  { level: 30, title: "Легенда" },
  { level: 40, title: "Бессмертный" },
];

/** Опыт, нужный для уровня L (накопительно): 0, 100, 300, 600, 1000… */
export const xpForLevel = (L) => 50 * L * (L - 1);

/** Уровень растёт от всего нанесённого урона и никогда не падает */
export function levelInfo(xp) {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  const from = xpForLevel(level);
  const to = xpForLevel(level + 1);
  const title = [...TITLES].reverse().find((t) => t.level <= level).title;
  const next = TITLES.find((t) => t.level > level) || null;
  return { level, xp, into: xp - from, need: to - from, progress: (xp - from) / (to - from), title, next };
}

export const totalXp = (hits) => hits.reduce((s, h) => s + (isGood(h) ? h.amount : 0), 0);

export const winReward = (tier) => 50 + 10 * Math.min(tier, 10);

/** Монеты: победы + закрытые задания дня − покупки */
export function coinsInfo({ weeks, hits, purchases }) {
  let fromWins = 0;
  for (const w of weeks) if (weekFight(hits, w).killedAt) fromWins += winReward(w.tier);
  const questDays = new Set();
  const byDay = new Map();
  for (const h of hits) {
    if (!h.quest) continue;
    let s = byDay.get(h.day);
    if (!s) byDay.set(h.day, (s = new Set()));
    s.add(h.action_id);
    if (s.size >= QUEST_SIZE) questDays.add(h.day);
  }
  const fromQuests = questDays.size * QUEST_COINS;
  const spent = purchases.reduce((s, p) => s + (p.price || 0), 0);
  return { balance: fromWins + fromQuests - spent, fromWins, fromQuests, spent };
}

/** Можно ли удалить отметку: только из текущей недели (прошлые закрыты) */
export function canDeleteHit(hit, nowMs) {
  return hit.week_start >= weekStartOf(localDay(nowMs));
}

/** Сколько раз действие отмечено сегодня */
export function todayCounts(hits, today) {
  const m = new Map();
  for (const h of hits) if (h.day === today) m.set(h.action_id, (m.get(h.action_id) || 0) + 1);
  return m;
}

export { dayStartMs };
