/* Настоящий Chrome на ширине айфона: скриншоты всех экранов и проверки,
   что нижнее меню у низа, страница не прокручивается, шторки не шире
   экрана, кнопки не налезают друг на друга.
     npm run visual            — по собранной версии (vite preview)
     npm run visual -- <url>   — по любому адресу */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { authSeed } from "./seed.mjs";

const CHROME = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) { console.log("Chrome не найден — визуальный прогон пропущен"); process.exit(0); }
const puppeteer = (await import("puppeteer-core")).default;

const OUT = "screenshots";
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

let server;
let base = process.argv[2];
if (!base) {
  server = spawn("npx", ["vite", "preview", "--port", "4174", "--strictPort"], { stdio: "ignore" });
  base = "http://localhost:4174";
  await new Promise((r) => setTimeout(r, 2500));
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--hide-scrollbars", "--no-first-run", "--autoplay-policy=no-user-gesture-required"] });
const problems = [];
const shots = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function openApp(seed, viewport) {
  const page = await browser.newPage();
  await page.setViewport({ ...viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  page.on("pageerror", (e) => problems.push("ОШИБКА JS: " + e.message));
  page.on("console", (m) => {
    const t = m.text();
    if (m.type() === "error" && !/supabase|Failed to fetch|ERR_|fonts\.g|net::/.test(t)) problems.push("КОНСОЛЬ: " + t.slice(0, 160));
  });
  page.on("response", (r) => { if (r.status() >= 400 && r.url().startsWith(base)) problems.push(`ОТВЕТ ${r.status()}: ${r.url()}`); });
  // фиктивный проект + все запросы к базе — как будто сети нет
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const u = req.url();
    if (u.includes("supabase.co")) return req.abort("internetdisconnected");
    if (u.endsWith("/config.js")) {
      return req.respond({ status: 200, contentType: "application/javascript", body: 'window.CONFIG={url:"https://visual.supabase.co",key:"sb_publishable_visual",vapidPublicKey:""};' });
    }
    req.continue();
  });
  await page.evaluateOnNewDocument((s) => { localStorage.clear(); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, seed);
  await page.goto(base + "/", { waitUntil: "networkidle2", timeout: 30000 });
  await sleep(1300);
  return page;
}

async function tap(page, label, { exact = false, last = false, wait = 650 } = {}) {
  const ok = await page.evaluate(({ text, exact, last }) => {
    const nodes = [...document.querySelectorAll("button")].filter((n) => {
      const t = (n.textContent || "").replace(/\s+/g, " ").trim();
      return exact ? t === text : t.includes(text);
    });
    const hit = last ? nodes.at(-1) : nodes[0];
    if (!hit) return false;
    hit.click();
    return true;
  }, { text: label, exact, last });
  if (!ok) problems.push(`КНОПКА НЕ НАЙДЕНА: ${label}`);
  await sleep(wait);
  return ok;
}

async function shot(page, name) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file });
  shots.push(file);
}

async function checkLayout(page, where) {
  const r = await page.evaluate(() => {
    const nav = document.querySelector("nav");
    const h = document.documentElement;
    const oy = [getComputedStyle(h).overflowY, getComputedStyle(document.body).overflowY];
    const wide = document.documentElement.scrollWidth > window.innerWidth + 1;
    // кнопки действий не должны налезать друг на друга
    const btns = [...document.querySelectorAll("main button")].map((b) => b.getBoundingClientRect()).filter((b) => b.width > 100 && b.height > 70);
    let overlap = 0;
    for (let i = 0; i < btns.length; i++) for (let j = i + 1; j < btns.length; j++) {
      const a = btns[i], b = btns[j];
      if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlap++;
    }
    return { gap: nav ? Math.round(window.innerHeight - nav.getBoundingClientRect().bottom) : null, scrolls: oy.some((v) => v === "auto" || v === "scroll"), wide, overlap };
  });
  if (r.gap === null) problems.push(`НЕТ НИЖНЕГО МЕНЮ (${where})`);
  else if (r.gap > 2) problems.push(`МЕНЮ НЕ У НИЗА (${where}): ${r.gap}px`);
  if (r.scrolls) problems.push(`СТРАНИЦА ПРОКРУЧИВАЕТСЯ (${where})`);
  if (r.wide) problems.push(`ВЫЛЕЗАЕТ ПО ГОРИЗОНТАЛИ (${where})`);
  if (r.overlap) problems.push(`КНОПКИ НАЛЕЗАЮТ (${where}): ${r.overlap}`);
}

async function checkSheet(page, name) {
  const bad = await page.evaluate(() => {
    const box = [...document.querySelectorAll("[data-sheet]")].at(-1);
    if (!box) return { missing: true };
    return box.scrollWidth > box.clientWidth + 1 ? { over: box.scrollWidth - box.clientWidth } : null;
  });
  if (bad?.missing) problems.push(`ШТОРКА НЕ ОТКРЫЛАСЬ: ${name}`);
  else if (bad) problems.push(`ШТОРКА ШИРЕ ЭКРАНА (${name}): на ${bad.over}px`);
}

// ---------- 1. опытный игрок, iPhone 14 Pro Max ----------
{
  const page = await openApp(authSeed("play"), { width: 430, height: 932 });
  await checkLayout(page, "бой");
  await shot(page, "01-бой");
  await tap(page, "Час учёбы", { wait: 160 });
  await shot(page, "02-удар");
  await sleep(900);
  await tap(page, "Залип в тиктоке", { wait: 220 });
  await shot(page, "03-отхил");
  await sleep(900);
  await tap(page, "сегодня");
  await checkSheet(page, "журнал дня");
  await shot(page, "04-журнал-дня");
  await tap(page, "Закрыть", { last: true });
  await tap(page, "🪙");
  await checkSheet(page, "магазин");
  await shot(page, "05-магазин");
  await tap(page, "Закрыть", { last: true });

  for (let i = 0; i < 30; i++) {
    const left = await page.evaluate(() => Number((document.body.innerText.match(/([\d ]+) \/ [\d ]+/)?.[1] || "0").replace(/\s/g, "")));
    if (!left) break;
    await tap(page, "Тренировка");
  }
  await sleep(1500);
  await shot(page, "06-победа");
  await tap(page, "Забрать награду");
  await sleep(500);
  await shot(page, "07-повержен");

  for (const [tab, name] of [["Сводка", "08-сводка"], ["Бои", "10-бои"], ["Я", "12-профиль"]]) {
    await tap(page, tab, { exact: true });
    await checkLayout(page, name);
    await shot(page, name);
  }
  await tap(page, "Сводка", { exact: true });
  await tap(page, "30 дней");
  await tap(page, "Фильтр");
  await checkSheet(page, "фильтр сводки");
  await tap(page, "Готово");
  await page.evaluate(() => document.querySelector("main .overflow-y-auto")?.scrollTo(0, 600));
  await sleep(300);
  await shot(page, "09-сводка-30-дней");
  await tap(page, "Бои", { exact: true });
  await tap(page, "Поражение");
  await checkSheet(page, "неделя");
  await shot(page, "11-неделя");
  await tap(page, "Закрыть", { last: true });
  await page.close();
}

// ---------- 2. самый узкий айфон: редакторы и шторки ----------
{
  const page = await openApp(authSeed("play"), { width: 375, height: 667 });
  await checkLayout(page, "бой SE");
  await shot(page, "13-бой-SE");
  await tap(page, "Я", { exact: true });
  for (const [row, name] of [["Действия", "14-действия"], ["Категории", "категории"], ["Криты и комбо", "15-криты"], ["Вечернее напоминание", "напоминание"], ["Сменить пароль", "пароль"]]) {
    await tap(page, row);
    await checkSheet(page, name);
    if (/^\d/.test(name)) await shot(page, name);
    if (row === "Действия") {
      await tap(page, "Тренировка", { last: true });
      await checkSheet(page, "редактор действия");
      await shot(page, "16-редактор");
      await tap(page, "Закрыть", { last: true });
    }
    if (row === "Криты и комбо") {
      await tap(page, "+ Своё правило");
      await tap(page, "Дни", { exact: true });
      await checkSheet(page, "новое правило");
      await shot(page, "17-правило");
    }
    await tap(page, "Закрыть", { last: true });
  }
  await page.close();
}

// ---------- 3. первый запуск и итоги прошлой недели ----------
{
  const page = await openApp(authSeed("fresh"), { width: 390, height: 844 });
  await shot(page, "18-знакомство");
  await tap(page, "Дальше");
  await shot(page, "19-выбор-действий");
  await page.close();

  const p2 = await openApp(authSeed("play", { overlays: true }), { width: 390, height: 844 });
  await sleep(700);
  await shot(p2, "20-итог-недели");
  await tap(p2, "Забрать награду");
  await sleep(1200);
  await shot(p2, "21-новый-босс");
  await p2.close();

  const p3 = await openApp({}, { width: 390, height: 844 });
  await shot(p3, "22-вход");
  await p3.close();
}

await browser.close();
if (server) server.kill();
console.log(`скриншотов: ${shots.length} → ${OUT}/`);
if (problems.length) {
  console.log("\nЗАМЕЧАНИЯ:");
  for (const p of [...new Set(problems)]) console.log(" •", p);
}
process.exit(problems.some((p) => !p.startsWith("КНОПКА НЕ НАЙДЕНА")) || problems.length ? 1 : 0);
