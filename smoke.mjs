/* Дымовой прогон: собранное приложение запускается в jsdom на тестовых данных,
   скрипт прощёлкивает экраны и шторки и ловит падения.
     node smoke.mjs dist         — экран входа
     node smoke.mjs dist auth    — опытный игрок: бой, удары, победа, все экраны
     node smoke.mjs dist fresh   — первый запуск: знакомство → бой */
import { JSDOM } from "jsdom";
import fs from "node:fs";
import path from "node:path";
import { authSeed } from "./seed.mjs";

const dist = process.argv[2];
const mode = process.argv[3] || "";
const html = fs.readFileSync(path.join(dist, "index.html"), "utf8");
const errors = [];

const dom = new JSDOM(html, { url: "http://localhost/", runScripts: "outside-only", pretendToBeVisual: true });
const { window } = dom;
window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
window.scrollTo = () => {};
window.fetch = async () => { throw new TypeError("Failed to fetch"); };
window.confirm = () => true;
Object.defineProperty(window.navigator, "serviceWorker", {
  configurable: true,
  value: { register: async () => ({}), getRegistration: async () => undefined, ready: new Promise(() => {}), addEventListener() {} },
});
Object.defineProperty(window.navigator, "onLine", { value: false, configurable: true });
window.HTMLCanvasElement.prototype.getContext = () => null;
class FakeWS { constructor() { this.readyState = 0; } send() {} close() {} addEventListener() {} removeEventListener() {} }
window.WebSocket = FakeWS;
globalThis.WebSocket = FakeWS;

window.onerror = (msg) => errors.push(String(msg));
window.addEventListener("error", (e) => errors.push(String(e.message || e.error)));
const origError = window.console.error;
window.console.error = (...a) => {
  const t = a.map(String).join(" ");
  if (/React|Warning|Uncaught|Error:/.test(t) && !/Failed to fetch|config\.js/.test(t)) errors.push("console: " + t.slice(0, 200));
  origError.apply(window.console, a);
};

const g = window;
for (const key of ["window", "document", "navigator", "location", "localStorage", "HTMLElement", "Element", "Node", "CustomEvent", "Event", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame", "matchMedia", "MutationObserver", "ResizeObserver", "IntersectionObserver"]) {
  if (g[key] !== undefined) globalThis[key] = g[key];
}
globalThis.self = g;

if (mode === "auth") for (const [k, v] of Object.entries(authSeed("play"))) window.localStorage.setItem(k, v);
if (mode === "fresh") for (const [k, v] of Object.entries(authSeed("fresh"))) window.localStorage.setItem(k, v);

// config.js — подставляем фиктивный проект, иначе вход заблокирован заглушкой
const cfg = fs.readFileSync(path.join(dist, "config.js"), "utf8")
  .replace("ВСТАВЬТЕ_PROJECT_URL", "https://smoke.supabase.co").replace("ВСТАВЬТЕ_PUBLISHABLE_KEY", "sb_publishable_smoke");
new Function("window", cfg)(g);

const entry = html.match(/<script[^>]+type="module"[^>]+src="([^"]+)"/)?.[1];
if (!entry) { console.error("в index.html нет модуля-точки входа"); process.exit(1); }
const code = fs.readFileSync(path.join(dist, entry.replace(/^\.?\//, "")), "utf8").replace(/\bimport\.meta\b/g, "__importMeta");
try {
  new Function("window", "document", "self", "globalThis", "__importMeta", code)(g, g.document, g, globalThis, { url: "http://localhost/" });
} catch (e) {
  errors.push("THROW: " + e.message);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(900);

const root = g.document.getElementById("root");
const text = () => (root.textContent || "").replace(/\s+/g, " ").trim();
const steps = [];
const expect = (cond, okText, badText) => steps.push(cond ? `ок: ${okText}` : `УПАЛО: ${badText}`);

async function click(label, { exact = false, last = false } = {}) {
  const nodes = [...g.document.querySelectorAll('button, [role="button"]')].filter((n) => {
    const t = (n.textContent || "").replace(/\s+/g, " ").trim();
    return exact ? t === label : t.includes(label);
  });
  const hit = last ? nodes.at(-1) : nodes[0];
  if (!hit) { steps.push(`НЕ НАЙДЕНО: ${label}`); return false; }
  const before = errors.length;
  hit.dispatchEvent(new g.MouseEvent("click", { bubbles: true, cancelable: true }));
  await sleep(380);
  steps.push(`${errors.length > before ? "УПАЛО" : "ок"}: ${label}`);
  return true;
}
function setInput(placeholderPart, value) {
  const el = [...g.document.querySelectorAll("input")].find((i) => (i.placeholder || "").includes(placeholderPart));
  if (!el) { steps.push(`НЕ НАЙДЕНО ПОЛЕ: ${placeholderPart}`); return; }
  const setter = Object.getOwnPropertyDescriptor(g.HTMLInputElement.prototype, "value").set;
  setter.call(el, value);
  el.dispatchEvent(new g.Event("input", { bubbles: true }));
}
const hpLeft = () => {
  const m = text().match(/([\d ]+) \/ ([\d ]+)/);
  return m ? Number(m[1].replace(/\s/g, "")) : NaN;
};

if (mode === "") {
  expect(text().includes("Регистрация") && text().includes("Войти"), "экран входа", "нет экрана входа");
  await click("Регистрация");
  expect(text().includes("Как тебя звать"), "форма регистрации", "регистрация не открылась");
}

if (mode === "fresh") {
  expect(text().includes("Каждую неделю"), "первый запуск открылся", "нет экрана знакомства");
  await click("Дальше");
  expect(text().includes("Чем будешь бить"), "выбор действий", "нет выбора действий");
  await click("Тренировка");
  await click("Тренировка"); // снять и вернуть галочку
  await click("Дальше ·");
  setInput("", "700");
  await click("Призвать босса");
  await sleep(600);
  expect(text().includes("НОВЫЙ БОСС") && text().includes("Сонный Слизень"), "босс представлен", `нет представления босса: ${text().slice(0, 120)}`);
  await click("В бой");
  await sleep(400);
  expect(text().includes("УДАРЫ") && text().includes("Тренировка"), "кнопки удара на экране боя", "кнопок нет");
  const hp0 = hpLeft();
  await click("Тренировка");
  const hp1 = hpLeft();
  expect(hp1 < hp0, `удар снял здоровье: ${hp0} → ${hp1}`, `удар не снял здоровье: ${hp0} → ${hp1}`);
  await click("Отменить");
  expect(hpLeft() === hp0, "отмена вернула здоровье", `после отмены ${hpLeft()} вместо ${hp0}`);
}

if (mode === "auth") {
  expect(text().includes("Барон Оправданий") || text().includes("Скроллер") || text().includes("Прокраст"), "босс на экране", `босса нет: ${text().slice(0, 100)}`);
  expect(/до конца недели/.test(text()), "таймер недели", "нет таймера");
  const hp0 = hpLeft();
  await click("Час учёбы");
  const hp1 = hpLeft();
  expect(hp1 < hp0, `удар: ${hp0} → ${hp1}`, `удар не прошёл: ${hp0} → ${hp1}`);
  await click("Отменить");
  expect(hpLeft() === hp0, "отмена удара", `отмена не вернула: ${hpLeft()}`);
  await click("Фастфуд");
  expect(hpLeft() === hp0, "щит погасил слабость", `слабость под щитом всё равно вылечила: ${hpLeft()}`);
  await click("Фастфуд");
  expect(hpLeft() > hp0, `слабость лечит: ${hp0} → ${hpLeft()}`, "слабость не вылечила");
  await click("сегодня");          // журнал дня
  expect(text().includes("Задание дня"), "журнал дня", "журнал не открылся");
  await click("Закрыть", { last: true });
  await click("🪙");
  expect(text().includes("Магазин"), "магазин", "магазин не открылся");
  await click("Закрыть", { last: true });

  // добиваем босса — должен появиться экран победы
  for (let i = 0; i < 40 && hpLeft() > 0; i++) await click("Тренировка");
  await sleep(1400);
  expect(text().includes("ПОБЕДА"), "экран победы после добивания", `победы нет, здоровье ${hpLeft()}`);
  await click("Забрать награду");
  await sleep(400);
  expect(text().includes("ПОВЕРЖЕН"), "босс отмечен поверженным", "нет отметки «повержен»");

  await click("Сводка", { exact: true });
  expect(text().includes("урона нанесено"), "сводка", "сводка пустая");
  for (const p of ["Прошлая", "30 дней", "Всё время", "Свой", "Эта неделя"]) await click(p);
  await click("Недели", { exact: true });
  await click("таблицей");
  await click("график");
  await click("Слабости", { exact: true });
  await click("Всё", { exact: true });
  await click("Фильтр");
  await click("Спорт");
  await click("Готово");
  expect(text().includes("Тренировка") && !text().includes("Час учёбы"), "фильтр по категории", "фильтр не сработал");

  await click("Бои", { exact: true });
  expect(text().includes("Победа") && text().includes("Поражение"), "история боёв", "в истории нет исходов");
  await click("Поражение");
  expect(text().includes("ПО ДНЯМ"), "детали недели", "детали не открылись");
  await click("Закрыть", { last: true });

  await click("Я", { exact: true });
  expect(text().includes("ТИТУЛЫ"), "профиль", "профиль пустой");
  await click("Действия");
  await click("Тренировка");
  expect(text().includes("Урон по боссу"), "редактор действия", "редактор не открылся");
  await click("своё", { exact: true });
  await click("Закрыть", { last: true });
  await click("+ Новое действие");
  await click("Лечит босса");
  await click("Закрыть", { last: true });
  await click("Закрыть", { last: true });
  await click("Категории");
  await click("+ Новая категория");
  await click("Отмена");
  await click("Закрыть", { last: true });
  await click("Криты и комбо");
  await click("+ Своё правило");
  await click("Дни", { exact: true });
  await click("Сб", { exact: true });
  await click("Добавить", { exact: true });
  expect(text().includes("Сб — ×2"), "своё правило крита", "правило не добавилось");
  await click("Закрыть", { last: true });
  await click("Вечернее напоминание");
  await click("Закрыть", { last: true });
  await click("Сменить пароль");
  await click("Закрыть", { last: true });
  await click("Бой", { exact: true });
  expect(text().includes("ПОВЕРЖЕН"), "вернулись в бой", "бой не открылся");
}

const mounted = root.innerHTML.trim().length > 0;
console.log(`[${mode || "вход"}] смонтировано: ${mounted ? "да" : "НЕТ"}, узлов: ${root.querySelectorAll("*").length}`);
if (steps.length) steps.forEach((x) => console.log("  " + x));
if (errors.length) {
  console.log("\nОШИБКИ:");
  [...new Set(errors)].slice(0, 8).forEach((e) => console.log(" •", e.slice(0, 300)));
}
const failed = steps.some((s) => s.startsWith("УПАЛО") || s.startsWith("НЕ НАЙДЕНО"));
process.exit(mounted && !errors.length && !failed ? 0 : 1);
