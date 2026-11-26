/* Всё время в игре — ташкентское (UTC+5, перехода на летнее время нет).
   Неделя боя: понедельник 00:00 — воскресенье 23:59 по Ташкенту, независимо
   от того, какой пояс выставлен в телефоне. Поэтому считаем от фиксированного
   сдвига, а не от Date#getHours. */

export const TZ_OFFSET_MIN = 300;
const OFF = TZ_OFFSET_MIN * 60000;
export const DAY_MS = 86400000;

/** «2026-11-27» — календарный день по Ташкенту для момента ms */
export function localDay(ms = Date.now()) {
  return new Date(ms + OFF).toISOString().slice(0, 10);
}

/** Часы и минуты по Ташкенту */
export function localHM(ms = Date.now()) {
  const d = new Date(ms + OFF);
  return { h: d.getUTCHours(), m: d.getUTCMinutes() };
}

const parse = (day) => Date.parse(day + "T00:00:00Z");

/** 1 = понедельник … 7 = воскресенье */
export function isoWeekday(day) {
  const d = new Date(parse(day)).getUTCDay();
  return d === 0 ? 7 : d;
}

export function addDays(day, n) {
  return new Date(parse(day) + n * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(a, b) {
  return Math.round((parse(b) - parse(a)) / DAY_MS);
}

/** Понедельник недели, в которую попадает день */
export function weekStartOf(day) {
  return addDays(day, 1 - isoWeekday(day));
}

/** Момент начала дня (00:00 по Ташкенту) в мс */
export function dayStartMs(day) {
  return parse(day) - OFF;
}

/** Момент конца недели — следующий понедельник 00:00 по Ташкенту */
export function weekEndMs(weekStart) {
  return dayStartMs(addDays(weekStart, 7));
}

export function plural(n, one, few, many) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}

/** Сколько осталось: «2 д 14 ч», «5 ч 12 мин», «8 мин» */
export function leftLabel(ms) {
  if (ms <= 0) return "время вышло";
  const min = Math.floor(ms / 60000);
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  const m = min % 60;
  if (d > 0) return `${d} д ${h} ч`;
  if (h > 0) return `${h} ч ${m} мин`;
  return `${Math.max(1, m)} мин`;
}

const MONTHS = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const MONTHS_FULL = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
export const WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

/** «27 ноя» */
export function dayLabel(day) {
  const [, m, d] = day.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

/** «24–30 ноя» или «29 сен – 5 окт» */
export function weekLabel(ws) {
  const we = addDays(ws, 6);
  const [, m1, d1] = ws.split("-").map(Number);
  const [, m2, d2] = we.split("-").map(Number);
  return m1 === m2 ? `${d1}–${d2} ${MONTHS[m2 - 1]}` : `${d1} ${MONTHS[m1 - 1]} – ${d2} ${MONTHS[m2 - 1]}`;
}

/** «ноябрь 2026» по «2026-11» */
export function monthLabel(ym) {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTHS_FULL[m - 1]} ${y}`;
}

/** «09:41» по Ташкенту */
export function clockLabel(ms) {
  const { h, m } = localHM(ms);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Число с пробелами по разрядам: 12 450 */
export function num(n) {
  return Math.round(n).toLocaleString("ru-RU").replace(/[\u00a0\u202f]/g, " ");
}
