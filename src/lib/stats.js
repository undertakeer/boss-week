/* Сводка: фильтры, разрезы, топы. Чистые функции — под модульные проверки. */
import { addDays, daysBetween, localDay, weekStartOf } from "./time";

export const PERIODS = [
  { id: "week", label: "Эта неделя" },
  { id: "lastweek", label: "Прошлая" },
  { id: "7d", label: "7 дней" },
  { id: "30d", label: "30 дней" },
  { id: "month", label: "Этот месяц" },
  { id: "90d", label: "3 месяца" },
  { id: "year", label: "Год" },
  { id: "all", label: "Всё время" },
  { id: "custom", label: "Свой" },
];

/** Границы периода включительно: { from, to } в виде дней */
export function periodRange(id, today, { firstDay, from, to } = {}) {
  switch (id) {
    case "week": return { from: weekStartOf(today), to: addDays(weekStartOf(today), 6) };
    case "lastweek": {
      const ws = addDays(weekStartOf(today), -7);
      return { from: ws, to: addDays(ws, 6) };
    }
    case "7d": return { from: addDays(today, -6), to: today };
    case "30d": return { from: addDays(today, -29), to: today };
    case "90d": return { from: addDays(today, -89), to: today };
    case "month": return { from: today.slice(0, 8) + "01", to: today };
    case "year": return { from: addDays(today, -364), to: today };
    case "all": return { from: firstDay && firstDay < today ? firstDay : today, to: today };
    case "custom": {
      let a = from || today;
      let b = to || today;
      if (a > b) [a, b] = [b, a];
      return { from: a, to: b };
    }
    default: return { from: today, to: today };
  }
}

/** Разрез по умолчанию: до 31 дня — по дням, до полугода — по неделям, дальше по месяцам */
export function autoGroup(range) {
  const n = daysBetween(range.from, range.to) + 1;
  if (n <= 31) return "day";
  if (n <= 182) return "week";
  return "month";
}

const bucketKey = (day, group) =>
  group === "day" ? day : group === "week" ? weekStartOf(day) : day.slice(0, 7);

function bucketKeys(range, group) {
  const keys = [];
  if (group === "month") {
    let [y, m] = range.from.slice(0, 7).split("-").map(Number);
    const end = range.to.slice(0, 7);
    for (;;) {
      const k = `${y}-${String(m).padStart(2, "0")}`;
      keys.push(k);
      if (k >= end || keys.length > 600) break;
      m++;
      if (m > 12) { m = 1; y++; }
    }
    return keys;
  }
  const step = group === "week" ? 7 : 1;
  for (let d = bucketKey(range.from, group); d <= range.to && keys.length < 2000; d = addDays(d, step)) keys.push(d);
  return keys;
}

/**
 * filter: { kind: "all" | "good" | "bad", categories: Set|null, actions: Set|null }
 * Пустой набор = без ограничения. Категория «без категории» — ключ "none".
 */
export function filterHits(hits, range, filter = {}) {
  const cats = filter.categories?.size ? filter.categories : null;
  const acts = filter.actions?.size ? filter.actions : null;
  return hits.filter((h) => {
    if (h.day < range.from || h.day > range.to) return false;
    if (filter.kind === "good" && h.kind !== "good") return false;
    if (filter.kind === "bad" && h.kind !== "bad") return false;
    if (cats && !cats.has(h.category_id || "none")) return false;
    if (acts && !acts.has(h.action_id)) return false;
    return true;
  });
}

/** Сумма слабости в статистике: щит её погасил, но привычка-то была — считаем отдельно */
const healOf = (h) => (h.shielded ? 0 : h.amount);

export function summarize(hits, range, filter, group = autoGroup(range)) {
  const list = filterHits(hits, range, filter);
  const keys = bucketKeys(range, group);
  const idx = new Map(keys.map((k, i) => [k, i]));
  const series = keys.map((k) => ({ key: k, dmg: 0, heal: 0, net: 0, count: 0 }));

  const byAction = new Map();
  const byCat = new Map();
  let dmg = 0, heal = 0, good = 0, bad = 0, crits = 0, shielded = 0;

  for (const h of list) {
    const b = series[idx.get(bucketKey(h.day, group))];
    const isGood = h.kind === "good";
    const val = isGood ? h.amount : healOf(h);
    if (b) {
      if (isGood) b.dmg += val; else b.heal += val;
      b.net = b.dmg - b.heal;
      b.count++;
    }
    if (isGood) { dmg += val; good++; if (h.crit) crits++; }
    else { heal += val; bad++; if (h.shielded) shielded++; }

    const ak = h.action_id || `t:${h.title}`;
    let a = byAction.get(ak);
    if (!a) byAction.set(ak, (a = { id: h.action_id, title: h.title, emoji: h.emoji, kind: h.kind, total: 0, count: 0, category_id: h.category_id || null }));
    a.total += h.amount; // в топе слабостей показываем полный штраф, даже под щитом
    a.count++;

    const ck = h.category_id || "none";
    let c = byCat.get(ck);
    if (!c) byCat.set(ck, (c = { id: ck, dmg: 0, heal: 0, count: 0 }));
    if (isGood) c.dmg += val; else c.heal += h.amount;
    c.count++;
  }

  const actionsList = [...byAction.values()];
  const days = daysBetween(range.from, range.to) + 1;
  const best = series.reduce((m, s) => (s.count && (!m || s.net > m.net) ? s : m), null);
  return {
    range, group, series,
    totals: { dmg, heal, net: dmg - heal, good, bad, crits, shielded, count: list.length, perDay: (dmg - heal) / days },
    topGood: actionsList.filter((a) => a.kind === "good").sort((a, b) => b.total - a.total),
    topBad: actionsList.filter((a) => a.kind === "bad").sort((a, b) => b.total - a.total),
    byCategory: [...byCat.values()].sort((a, b) => b.dmg + b.heal - (a.dmg + a.heal)),
    best,
  };
}

export const firstDayOf = (hits) => hits.reduce((m, h) => (!m || h.day < m ? h.day : m), null) || localDay();
