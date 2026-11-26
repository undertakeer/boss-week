/* Палитра и заготовки для первого запуска. */

export const PALETTE = {
  cyan: "#3CF0FF",
  blue: "#4C8DFF",
  violet: "#A87CFF",
  pink: "#FF5CC8",
  orange: "#FF9A3C",
  yellow: "#FFE45C",
  lime: "#9BFF5C",
  mint: "#3CFFB4",
  red: "#FF3B5C",
  crimson: "#FF2B8A",
  rust: "#FF6B3C",
};

export const GOOD_COLORS = ["cyan", "blue", "violet", "pink", "orange", "yellow", "lime", "mint"];
export const BAD_COLORS = ["red", "crimson", "rust"];

export const colorOf = (key, kind = "good") =>
  PALETTE[key] || (kind === "bad" ? PALETTE.red : PALETTE.cyan);

export const PRESET_CATEGORIES = [
  { key: "sport", title: "Спорт", emoji: "💪", color: "orange" },
  { key: "mind", title: "Учёба и работа", emoji: "🧠", color: "violet" },
  { key: "health", title: "Здоровье", emoji: "🫀", color: "mint" },
  { key: "mode", title: "Режим", emoji: "⏰", color: "blue" },
  { key: "screen", title: "Экран", emoji: "📱", color: "pink" },
  { key: "food", title: "Еда", emoji: "🍔", color: "yellow" },
];

export const PRESET_ACTIONS = [
  { kind: "good", title: "Тренировка", emoji: "🏋️", points: 40, cat: "sport", color: "orange", on: true },
  { kind: "good", title: "Пробежка", emoji: "🏃", points: 30, cat: "sport", color: "lime", on: false },
  { kind: "good", title: "Встал до 7", emoji: "🌅", points: 25, cat: "mode", color: "yellow", on: true },
  { kind: "good", title: "Час учёбы", emoji: "📚", points: 30, cat: "mind", color: "violet", on: true },
  { kind: "good", title: "Час работы без отвлечений", emoji: "💻", points: 30, cat: "mind", color: "blue", on: false },
  { kind: "good", title: "Не курил сегодня", emoji: "🚭", points: 30, cat: "health", color: "mint", on: false },
  { kind: "good", title: "10 000 шагов", emoji: "👟", points: 20, cat: "sport", color: "cyan", on: true },
  { kind: "good", title: "Выпил 2 л воды", emoji: "💧", points: 10, cat: "health", color: "cyan", on: false },
  { kind: "good", title: "Лёг до 23:00", emoji: "🌙", points: 20, cat: "mode", color: "blue", on: true },
  { kind: "good", title: "Прочитал 20 страниц", emoji: "📖", points: 15, cat: "mind", color: "pink", on: false },
  { kind: "bad", title: "Проспал", emoji: "😴", points: 30, cat: "mode", color: "red", on: true },
  { kind: "bad", title: "Фастфуд", emoji: "🍔", points: 25, cat: "food", color: "rust", on: true },
  { kind: "bad", title: "Залип в тиктоке 2 часа", emoji: "📱", points: 40, cat: "screen", color: "crimson", on: true },
  { kind: "bad", title: "Сигарета", emoji: "🚬", points: 20, cat: "health", color: "red", on: false },
  { kind: "bad", title: "Пропустил тренировку", emoji: "🛋️", points: 30, cat: "sport", color: "rust", on: false },
];

export const EMOJIS = [
  "🏋️", "🏃", "🚴", "🧘", "🤸", "⚽️", "🥊", "🏊", "👟", "💪",
  "📚", "📖", "🧠", "💻", "✍️", "🎯", "🧹", "🛏️", "🌅", "🌙",
  "💧", "🥗", "🍎", "🚭", "🫀", "🦷", "🧴", "💊", "🙏", "💰",
  "😴", "🍔", "🍕", "🍩", "🥤", "🍺", "🚬", "📱", "🎮", "📺",
  "🛋️", "😡", "💸", "⏰", "🤬", "🌀", "🔥", "⚡️", "⭐️", "🏆",
];
