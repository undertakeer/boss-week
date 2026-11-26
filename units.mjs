/* Модульные проверки игровой арифметики: даты недели по Ташкенту, урон,
   комбо, криты, здоровье босса, монеты, сводка. Глазами такие ошибки не
   видны. Браузерные модули собираем для Node через esbuild. */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildSync } from "esbuild";

const tmp = path.join(os.tmpdir(), `bw-units-${process.pid}.mjs`);
buildSync({ entryPoints: ["units.entry.js"], bundle: true, format: "esm", platform: "node", outfile: tmp, logLevel: "silent" });
const M = await import(`file://${tmp}`);
fs.rmSync(tmp, { force: true });

let passed = 0;
const check = (name, fn) => {
  try { fn(); passed++; }
  catch (e) { console.error(`УПАЛО: ${name}\n  ${e.message}`); process.exitCode = 1; }
};

// Ташкент = UTC+5. 2026-11-30 — понедельник.
const T = (iso) => Date.parse(iso); // iso с явным смещением
let seq = 0;
const hit = (over) => ({ id: "x" + ++seq, action_id: "a1", kind: "good", amount: 10, shielded: false, quest: false, crit: false, ...over,
  week_start: over.week_start ?? M.weekStartOf(over.day), at: over.at ?? over.day + "T12:00:00+05:00" });

check("день и неделя считаются по Ташкенту, а не по UTC", () => {
  // 30 ноября 20:30 UTC = 1 декабря 01:30 в Ташкенте
  assert.equal(M.localDay(T("2026-11-30T20:30:00Z")), "2026-12-01");
  assert.equal(M.localDay(T("2026-11-30T18:59:00Z")), "2026-11-30");
  // воскресенье 23:30 по Ташкенту ещё в старой неделе
  assert.equal(M.weekStartOf(M.localDay(T("2026-12-06T23:30:00+05:00"))), "2026-11-30");
  assert.equal(M.weekStartOf(M.localDay(T("2026-12-07T00:00:00+05:00"))), "2026-12-07");
  assert.equal(M.weekStartOf("2026-11-30"), "2026-11-30");
  assert.equal(M.weekStartOf("2026-11-29"), "2026-11-23");
});

check("конец недели — понедельник 00:00 Ташкента", () => {
  assert.equal(new Date(M.weekEndMs("2026-11-30")).toISOString(), "2026-12-06T19:00:00.000Z");
});

check("неделя через границу месяца и года", () => {
  assert.equal(M.weekStartOf("2027-01-01"), "2026-12-28");
  assert.equal(M.addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(M.weekLabel("2026-12-28"), "28 дек – 3 янв");
});

check("остаток времени по-человечески", () => {
  assert.equal(M.leftLabel((2 * 24 + 14) * 3600000 + 5 * 60000), "2 д 14 ч");
  assert.equal(M.leftLabel(5 * 3600000 + 12 * 60000), "5 ч 12 мин");
  assert.equal(M.leftLabel(30 * 1000), "1 мин");
  assert.equal(M.leftLabel(0), "время вышло");
});

check("склонения", () => {
  assert.equal(M.plural(1, "день", "дня", "дней"), "день");
  assert.equal(M.plural(3, "день", "дня", "дней"), "дня");
  assert.equal(M.plural(11, "день", "дня", "дней"), "дней");
  assert.equal(M.plural(21, "день", "дня", "дней"), "день");
});

check("серия: дни подряд с плюсом, провал сжигает", () => {
  const hits = [hit({ day: "2026-12-01" }), hit({ day: "2026-12-02" }), hit({ day: "2026-12-03" })];
  assert.equal(M.streakInfo(hits, [], "2026-12-04").before, 3);
  assert.equal(M.streakInfo(hits, [], "2026-12-05").before, 0, "пропуск 4-го сжигает серию");
  // сегодня уже в плюсе — текущая серия на день длиннее
  assert.equal(M.streakInfo([...hits, hit({ day: "2026-12-04" })], [], "2026-12-04").current, 4);
});

check("серия: день с минусом — провал, щит спасает итог дня", () => {
  const bad = { kind: "bad", amount: 50 };
  const hits = [hit({ day: "2026-12-01" }), hit({ day: "2026-12-02" }), hit({ day: "2026-12-02", ...bad })];
  assert.equal(M.streakInfo(hits, [], "2026-12-03").before, 0);
  const shielded = [hit({ day: "2026-12-01" }), hit({ day: "2026-12-02" }), hit({ day: "2026-12-02", ...bad, shielded: true })];
  assert.equal(M.streakInfo(shielded, [], "2026-12-03").before, 2);
});

check("заморозка спасает провальный день, даже купленная на следующий день", () => {
  const hits = [hit({ day: "2026-12-01" }), hit({ day: "2026-12-02" }), hit({ day: "2026-12-04" })];
  const p = [{ kind: "freeze", day: "2026-12-04", price: 30 }];
  const s = M.streakInfo(hits, p, "2026-12-05");
  assert.equal(s.before, 3);
  assert.ok(s.frozen.has("2026-12-03"));
  assert.equal(s.freezesLeft, 0);
});

check("заморозка не тратится на старые дыры и на нулевую серию", () => {
  const hits = [hit({ day: "2026-11-01" }), hit({ day: "2026-12-04" })];
  const p = [{ kind: "freeze", day: "2026-12-04" }];
  const s = M.streakInfo(hits, p, "2026-12-05");
  assert.equal(s.before, 1);
  assert.equal(s.freezesLeft, 1);
});

const A = (over) => ({ id: "a1", kind: "good", title: "Тренировка", emoji: "🏋️", points: 30, category_id: null, archived: false, ...over });

check("урон: крит до 9 утра бьёт вдвое, после — нет", () => {
  const rules = M.DEFAULT_CRIT_RULES;
  const base = { action: A(), hits: [], purchases: [], actions: [A()], rules, seed: "u", comboOn: false };
  const early = M.computeHit({ ...base, actions: [], atMs: T("2026-12-01T08:59:00+05:00") });
  assert.equal(early.crit, true); assert.equal(early.amount, 60);
  const late = M.computeHit({ ...base, actions: [], atMs: T("2026-12-01T09:00:00+05:00") });
  assert.equal(late.crit, false); assert.equal(late.amount, 30);
});

check("крит смотрит на ташкентские часы: 03:30 UTC = 08:30 Ташкента", () => {
  const r = M.computeHit({ action: A(), atMs: T("2026-12-01T03:30:00Z"), hits: [], purchases: [], actions: [], rules: M.DEFAULT_CRIT_RULES, comboOn: false });
  assert.equal(r.crit, true);
});

check("криты не перемножаются — берётся сильнейший", () => {
  const rules = [{ id: "1", type: "before", hour: 9, mult: 2, on: true }, { id: "2", type: "days", days: [2], mult: 3, on: true }];
  const r = M.computeHit({ action: A(), atMs: T("2026-12-01T08:00:00+05:00"), hits: [], purchases: [], actions: [], rules, comboOn: false });
  assert.equal(r.amount, 90);
});

check("комбо: +10% за день серии, максимум ×1.5", () => {
  assert.equal(M.comboMult(0), 1);
  assert.equal(M.comboMult(3), 1.3);
  assert.equal(M.comboMult(12), 1.5);
  const hits = ["2026-11-27", "2026-11-28", "2026-11-29", "2026-11-30"].map((day) => hit({ day }));
  const r = M.computeHit({ action: A(), atMs: T("2026-12-01T12:00:00+05:00"), hits, purchases: [], actions: [], rules: [] });
  assert.equal(r.combo, 1.4); assert.equal(r.amount, 42);
});

check("задание дня: ×1.5 только за первый раз, одинаково на всех устройствах", () => {
  const actions = [A({ id: "a1" }), A({ id: "a2" }), A({ id: "a3" }), A({ id: "a4" }), A({ id: "b1", kind: "bad" })];
  const q1 = M.questFor(actions, "2026-12-01", "u");
  assert.deepEqual(q1, M.questFor([...actions].reverse(), "2026-12-01", "u"));
  assert.equal(q1.length, 3);
  assert.ok(!q1.includes("b1"), "слабость не может быть заданием");
  const act = actions.find((a) => a.id === q1[0]);
  const at = T("2026-12-01T12:00:00+05:00");
  const first = M.computeHit({ action: act, atMs: at, hits: [], purchases: [], actions, rules: [], seed: "u" });
  assert.equal(first.quest, true); assert.equal(first.amount, 45);
  const second = M.computeHit({ action: act, atMs: at, hits: [{ ...first, id: "h" }], purchases: [], actions, rules: [], seed: "u" });
  assert.equal(second.quest, false); assert.equal(second.amount, 30);
});

check("потолок множителя ×4", () => {
  const actions = [A()];
  const hits = ["2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29", "2026-11-30"].map((day) => hit({ day }));
  const r = M.computeHit({ action: A(), atMs: T("2026-12-01T07:00:00+05:00"), hits, purchases: [{ kind: "double", day: "2026-12-01" }], actions, rules: M.DEFAULT_CRIT_RULES, seed: "u" });
  assert.equal(r.mult, 4); assert.equal(r.amount, 120);
});

check("щит гасит одну слабость, отмена отметки возвращает щит", () => {
  const bad = A({ id: "b", kind: "bad", points: 40 });
  const p = [{ kind: "shield", price: 40 }];
  const r1 = M.computeHit({ action: bad, atMs: Date.now(), hits: [], purchases: p, actions: [], rules: [] });
  assert.equal(r1.shielded, true);
  const r2 = M.computeHit({ action: bad, atMs: Date.now(), hits: [r1], purchases: p, actions: [], rules: [] });
  assert.equal(r2.shielded, false);
  assert.equal(M.shieldsLeft([], p), 1);
});

const W = { week_start: "2026-11-30", hp: 100, days_total: 7, tier: 0 };
check("бой: удар снимает, слабость лечит, мёртвый босс не воскресает", () => {
  const hits = [
    hit({ day: "2026-11-30", amount: 60, at: "2026-11-30T10:00:00+05:00" }),
    hit({ day: "2026-11-30", kind: "bad", amount: 20, at: "2026-11-30T11:00:00+05:00" }),
    hit({ day: "2026-12-01", amount: 60, at: "2026-12-01T10:00:00+05:00" }),
    hit({ day: "2026-12-02", kind: "bad", amount: 500, at: "2026-12-02T10:00:00+05:00" }),
  ];
  const f = M.weekFight(hits.slice(0, 2), W);
  assert.equal(f.left, 60);
  const g = M.weekFight(hits, W);
  assert.equal(g.left, 0); assert.ok(g.killedAt); assert.equal(g.heal, 520);
  assert.equal(M.weekResult(W, g, T("2026-12-02T12:00:00+05:00")), "won");
});

check("бой: перелечить можно максимум до 150%", () => {
  const f = M.weekFight([hit({ day: "2026-11-30", kind: "bad", amount: 999 })], W);
  assert.equal(f.left, 150);
});

check("бой: чужие недели не учитываются, итог недели — поражение после воскресенья", () => {
  const f = M.weekFight([hit({ day: "2026-11-29", amount: 999 })], W);
  assert.equal(f.left, 100);
  assert.equal(M.weekResult(W, f, T("2026-12-06T23:59:00+05:00")), "active");
  assert.equal(M.weekResult(W, f, T("2026-12-07T00:00:00+05:00")), "lost");
});

check("план на день считается от начала дня и не прыгает", () => {
  const w = { ...W, hp: 700 };
  const hits = [hit({ day: "2026-11-30", amount: 100 })];
  // вторник: осталось 600 на 6 дней
  const p = M.dailyPlan(hits, w, T("2026-12-01T10:00:00+05:00"));
  assert.equal(p.daysLeft, 6); assert.equal(p.plan, 100); assert.equal(p.leftToday, 100);
  const p2 = M.dailyPlan([...hits, hit({ day: "2026-12-01", amount: 70 })], w, T("2026-12-01T15:00:00+05:00"));
  assert.equal(p2.plan, 100); assert.equal(p2.leftToday, 30);
  // воскресенье — один день
  assert.equal(M.dailyPlan([], w, T("2026-12-06T10:00:00+05:00")).daysLeft, 1);
});

check("здоровье: первая неделя по оценке, с середины недели — меньше", () => {
  assert.equal(M.hpForNewWeek({ pastWeeks: [], hits: [], estimate: 700, wins: 0, weekStart: "2026-11-30", today: "2026-11-30" }).hp, 700);
  // начал в четверг — 4 дня из 7
  const r = M.hpForNewWeek({ pastWeeks: [], hits: [], estimate: 700, wins: 0, weekStart: "2026-11-30", today: "2026-12-03" });
  assert.equal(r.days, 4); assert.equal(r.hp, 400);
  // пустая оценка не даёт нулевого босса
  assert.equal(M.hpForNewWeek({ pastWeeks: [], hits: [], estimate: "", wins: 0, weekStart: "2026-11-30", today: "2026-11-30" }).hp, 50);
});

check("здоровье: среднее × коэффициент, скачок не больше +30%", () => {
  const past = [{ week_start: "2026-11-23", hp: 1000, days_total: 7, tier: 0 }];
  const mk = (amount) => [hit({ day: "2026-11-24", amount })];
  // набрал 1000 → 1000 × 1.12 (одна победа)
  assert.equal(M.hpForNewWeek({ pastWeeks: past, hits: mk(1000), estimate: 0, wins: 1, weekStart: "2026-11-30", today: "2026-11-30" }).hp, 1120);
  // набрал 5000 → срезается до 1300
  assert.equal(M.hpForNewWeek({ pastWeeks: past, hits: mk(5000), estimate: 0, wins: 1, weekStart: "2026-11-30", today: "2026-11-30" }).hp, 1300);
  // ничего не делал → не ниже 70%
  assert.equal(M.hpForNewWeek({ pastWeeks: past, hits: [], estimate: 0, wins: 0, weekStart: "2026-11-30", today: "2026-11-30" }).hp, 700);
});

check("неполная прошлая неделя приводится к полной", () => {
  const past = [{ week_start: "2026-11-23", hp: 400, days_total: 4, tier: 0 }];
  const hits = [hit({ day: "2026-11-27", amount: 400 })];
  // 400 за 4 дня = 700 за неделю × 1.1 = 770
  assert.equal(M.hpForNewWeek({ pastWeeks: past, hits, estimate: 0, wins: 0, weekStart: "2026-11-30", today: "2026-11-30" }).hp, 770);
});

check("новая неделя: босс по числу побед", () => {
  const weeks = [{ week_start: "2026-11-23", hp: 100, days_total: 7, tier: 0 }];
  const won = M.makeWeek({ weeks, hits: [hit({ day: "2026-11-24", amount: 100 })], estimate: 0, nowMs: T("2026-11-30T10:00:00+05:00") });
  assert.equal(won.tier, 1); assert.equal(won.week_start, "2026-11-30");
  const lost = M.makeWeek({ weeks, hits: [], estimate: 0, nowMs: T("2026-11-30T10:00:00+05:00") });
  assert.equal(lost.tier, 0, "проиграл — тот же босс возвращается");
  assert.equal(M.bossForTier(12).name.endsWith(" II"), true);
});

check("уровень: 0→1, 100→2, 300→3, никогда не падает от слабостей", () => {
  assert.equal(M.levelInfo(0).level, 1);
  assert.equal(M.levelInfo(99).level, 1);
  assert.equal(M.levelInfo(100).level, 2);
  assert.equal(M.levelInfo(300).level, 3);
  assert.equal(M.levelInfo(4500).level, 10);
  assert.equal(M.totalXp([hit({ day: "2026-12-01", amount: 50 }), hit({ day: "2026-12-01", kind: "bad", amount: 500 })]), 50);
  assert.equal(M.levelInfo(1000).title, "Охотник на боссов");
});

check("монеты: победы + задания − покупки", () => {
  const weeks = [W];
  const hits = [
    hit({ day: "2026-11-30", amount: 100 }),
    hit({ day: "2026-12-01", quest: true, action_id: "q1" }),
    hit({ day: "2026-12-01", quest: true, action_id: "q2" }),
    hit({ day: "2026-12-01", quest: true, action_id: "q3" }),
    hit({ day: "2026-12-02", quest: true, action_id: "q1" }),
  ];
  const c = M.coinsInfo({ weeks, hits, purchases: [{ kind: "shield", price: 40 }] });
  assert.equal(c.fromWins, 50); assert.equal(c.fromQuests, 10); assert.equal(c.balance, 20);
});

check("удалять можно только отметки текущей недели", () => {
  const now = T("2026-12-01T10:00:00+05:00");
  assert.equal(M.canDeleteHit({ week_start: "2026-11-30" }, now), true);
  assert.equal(M.canDeleteHit({ week_start: "2026-11-23" }, now), false);
});

check("сводка: периоды", () => {
  const today = "2026-12-02";
  assert.deepEqual(M.periodRange("week", today), { from: "2026-11-30", to: "2026-12-06" });
  assert.deepEqual(M.periodRange("lastweek", today), { from: "2026-11-23", to: "2026-11-29" });
  assert.deepEqual(M.periodRange("month", today), { from: "2026-12-01", to: "2026-12-02" });
  assert.deepEqual(M.periodRange("custom", today, { from: "2026-12-05", to: "2026-11-01" }), { from: "2026-11-01", to: "2026-12-05" });
  assert.equal(M.autoGroup({ from: "2026-11-01", to: "2026-11-30" }), "day");
  assert.equal(M.autoGroup({ from: "2026-01-01", to: "2026-12-30" }), "month");
});

check("сводка: фильтры, разрез, топы, категории", () => {
  const hits = [
    hit({ day: "2026-12-01", amount: 30, action_id: "a1", title: "Зал", category_id: "c1" }),
    hit({ day: "2026-12-01", amount: 20, action_id: "a2", title: "Учёба", category_id: null }),
    hit({ day: "2026-12-03", amount: 30, action_id: "a1", title: "Зал", category_id: "c1" }),
    hit({ day: "2026-12-03", kind: "bad", amount: 40, action_id: "b1", title: "Тикток", category_id: "c2" }),
    hit({ day: "2026-12-03", kind: "bad", amount: 40, action_id: "b1", title: "Тикток", category_id: "c2", shielded: true }),
    hit({ day: "2026-11-01", amount: 999, action_id: "a1" }),
  ];
  const range = { from: "2026-11-30", to: "2026-12-06" };
  const s = M.summarize(hits, range, { kind: "all" });
  assert.equal(s.series.length, 7);
  assert.equal(s.totals.dmg, 80); assert.equal(s.totals.heal, 40, "щит не добавляет хила");
  assert.equal(s.topGood[0].title, "Зал"); assert.equal(s.topGood[0].total, 60);
  assert.equal(s.topBad[0].total, 80, "в худших привычках виден полный штраф");
  assert.equal(s.series[1].net, 50); assert.equal(s.series[3].net, -10);
  const onlyC1 = M.summarize(hits, range, { kind: "all", categories: new Set(["c1"]) });
  assert.equal(onlyC1.totals.dmg, 60);
  const none = M.summarize(hits, range, { kind: "all", categories: new Set(["none"]) });
  assert.equal(none.totals.dmg, 20);
  const bad = M.summarize(hits, range, { kind: "bad" });
  assert.equal(bad.totals.dmg, 0); assert.equal(bad.totals.bad, 2);
  const weeks = M.summarize(hits, { from: "2026-11-01", to: "2026-12-06" }, { kind: "all" }, "week");
  assert.equal(weeks.series[0].key, "2026-10-26");
  assert.equal(weeks.series.at(-1).key, "2026-11-30");
  const months = M.summarize(hits, { from: "2026-11-01", to: "2026-12-06" }, { kind: "all" }, "month");
  assert.deepEqual(months.series.map((x) => x.key), ["2026-11", "2026-12"]);
  assert.equal(months.series[0].dmg, 999);
});

check("правило крита читается по-русски", () => {
  assert.equal(M.ruleLabel(M.DEFAULT_CRIT_RULES[0]), "любое действие до 9:00 — ×2");
  assert.equal(M.ruleLabel({ type: "days", days: [6, 1], mult: 1.5, actionId: "a1" }, [A()]), "Тренировка Пн, Сб — ×1.5");
});

check("числа в полях: запятая, пробелы, мусор", () => {
  assert.equal(M.parsePoints("2,5"), 3);
  assert.equal(M.parsePoints(" 30 "), 30);
  assert.equal(M.parsePoints("1 200"), 1200);
  assert.equal(M.parsePoints(""), null);
  assert.equal(M.parsePoints("abc"), null);
  assert.equal(M.parsePoints("0"), null);
  assert.equal(M.parsePoints("-5"), null);
});

check("ошибки базы расшифровываются", () => {
  assert.match(M.humanError({ code: "42P01", message: 'relation "public.hits" does not exist' }), /прогоните/i);
  assert.match(M.humanError({ code: "42703" }), /прогоните/i);
  assert.match(M.humanError({ message: "Failed to fetch" }), /интернет/i);
  assert.equal(M.isNetworkError({ message: "TypeError: Load failed" }), true);
  assert.equal(M.isNetworkError({ code: "23514", message: "violates check" }), false);
});

check("у каждого заготовленного действия есть очки и тип", () => {
  for (const p of M.PRESET_ACTIONS) {
    assert.ok(p.points > 0 && ["good", "bad"].includes(p.kind) && p.title, JSON.stringify(p));
  }
});

console.log(process.exitCode ? `\nпроверки упали (прошло ${passed})` : `все проверки прошли: ${passed}`);
