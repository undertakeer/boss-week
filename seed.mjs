// Тестовые данные для обоих прогонов: jsdom (smoke.mjs) и настоящий Chrome (visual.mjs).
// Ключи те же, что пишет приложение, поэтому экраны рисуются из «кэша» без сети.
const OFF = 5 * 3600000; // Ташкент
const DAY = 86400000;
const localDay = (ms) => new Date(ms + OFF).toISOString().slice(0, 10);
const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
const weekStart = (d) => { const wd = new Date(Date.parse(d + "T00:00:00Z")).getUTCDay() || 7; return addDays(d, 1 - wd); };

export const UID = "00000000-0000-4000-8000-000000000001";

const session = () => {
  const future = Math.floor(Date.now() / 1000) + 3600 * 24 * 365;
  return JSON.stringify({
    access_token: "smoke", token_type: "bearer", expires_at: future, expires_in: 31536000, refresh_token: "smoke",
    user: { id: UID, email: "brat@bossweek.app", aud: "authenticated", role: "authenticated" },
  });
};

/** mode: "play" — опытный игрок с историей; "fresh" — только что зарегистрировался */
export function authSeed(mode = "play", { overlays = false } = {}) {
  const out = { "boss-week-auth": session() };
  const today = localDay(Date.now());
  const ws = weekStart(today);

  if (mode === "fresh") {
    out[`bw:data:${UID}`] = JSON.stringify({
      profile: { id: UID, display_name: "Брат", onboarded: false, estimate: 0, settings: {} },
      actions: [], categories: [], hits: [], weeks: [], purchases: [], hitsFull: true,
    });
    return out;
  }

  const categories = [
    { id: "c1", title: "Спорт", emoji: "💪", color: "orange", position: 0 },
    { id: "c2", title: "Учёба", emoji: "🧠", color: "violet", position: 1 },
    { id: "c3", title: "Экран", emoji: "📱", color: "pink", position: 2 },
  ];
  const actions = [
    { id: "a1", kind: "good", title: "Тренировка", emoji: "🏋️", color: "orange", points: 40, category_id: "c1", position: 0, archived: false },
    { id: "a2", kind: "good", title: "Встал до 7", emoji: "🌅", color: "yellow", points: 25, category_id: null, position: 1, archived: false },
    { id: "a3", kind: "good", title: "Час учёбы", emoji: "📚", color: "violet", points: 30, category_id: "c2", position: 2, archived: false },
    { id: "a4", kind: "good", title: "10 000 шагов", emoji: "👟", color: "cyan", points: 20, category_id: "c1", position: 3, archived: false },
    { id: "a5", kind: "good", title: "Не курил сегодня", emoji: "🚭", color: "mint", points: 30, category_id: null, position: 4, archived: false },
    { id: "b1", kind: "bad", title: "Проспал", emoji: "😴", color: "red", points: 30, category_id: null, position: 0, archived: false },
    { id: "b2", kind: "bad", title: "Залип в тиктоке 2 часа", emoji: "📱", color: "crimson", points: 40, category_id: "c3", position: 1, archived: false },
    { id: "b3", kind: "bad", title: "Фастфуд", emoji: "🍔", color: "rust", points: 25, category_id: null, position: 2, archived: false },
  ];
  const byId = Object.fromEntries(actions.map((a) => [a.id, a]));

  let n = 0;
  const hits = [];
  const add = (day, id, hour = 12, extra = {}) => {
    const a = byId[id];
    const at = new Date(Date.parse(day + "T00:00:00Z") - OFF + hour * 3600000 + (n % 50) * 60000).toISOString();
    hits.push({
      id: `h${++n}`, user_id: UID, action_id: id, kind: a.kind, title: a.title, emoji: a.emoji, category_id: a.category_id,
      base: a.points, mult: 1, combo: 1, amount: a.points, crit: false, quest: false, doubled: false, shielded: false,
      at, day, week_start: weekStart(day), ...extra,
    });
  };

  // три прошлые недели: победа, поражение, победа
  const weeks = [];
  const past = [[-21, 0, 600, true], [-14, 1, 700, false], [-7, 1, 720, true]];
  for (const [off, tier, hp, win] of past) {
    const w = addDays(ws, off);
    weeks.push({ week_start: w, hp, tier, days_total: 7, boss_name: "" });
    for (let d = 0; d < 7; d++) {
      const day = addDays(w, d);
      add(day, "a1", 8, d % 2 ? {} : { crit: true, mult: 2, amount: 80 });
      add(day, "a3", 19);
      if (win || d % 3) add(day, "a4", 17);
      if (d % 3 === 0) add(day, "b2", 22);
      if (!win && d % 2) add(day, "b1", 9);
      if (d === 2) add(day, "a2", 6, { quest: true });
    }
  }
  weeks.push({ week_start: ws, hp: 820, tier: 2, days_total: 7, boss_name: "" });
  // текущая неделя до сегодняшнего дня включительно
  for (let day = ws; day <= today; day = addDays(day, 1)) {
    add(day, "a1", 8, { crit: true, mult: 2, amount: 80 });
    if (day < today) { add(day, "a3", 18); add(day, "b3", 21); }
  }
  add(today, "b2", 13, { shielded: true });

  const purchases = [
    { id: "p1", user_id: UID, kind: "shield", price: 40, day: addDays(today, -3) },
    { id: "p2", user_id: UID, kind: "shield", price: 40, day: addDays(today, -1) },
  ];

  out[`bw:data:${UID}`] = JSON.stringify({
    profile: { id: UID, display_name: "Брат", onboarded: true, estimate: 600, settings: {}, reminder_on: false, reminder_time: "21:00" },
    actions, categories, hits, weeks, purchases, hitsFull: true,
  });
  if (!overlays) {
    out[`bw:seen:${UID}:res:${addDays(ws, -7)}`] = "true";
    out[`bw:seen:${UID}:intro:${ws}`] = "true";
  }
  return out;
}
