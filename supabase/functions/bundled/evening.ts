// evening — собрано из evening/index.ts и _shared/push.ts.
// Файл сгенерирован: npm run bundle:functions. Править нужно исходники.

import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.58.0";

// ────────── _shared/push.ts ──────────

// Общая часть функций: отправка web-push, клиент с полными правами, ответы.


const VAPID_PUBLIC = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
const VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") ?? "mailto:admin@example.com";

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);

/** Клиент с полными правами: сначала новый secret-ключ, потом стандартный service_role */
function adminClient() {
  const url = Deno.env.get("SUPABASE_URL")!;
  const key =
    Deno.env.get("SERVICE_KEY") ??
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  return createClient(url, key, { auth: { persistSession: false } });
}

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

type Payload = { title: string; body: string; tag?: string; url?: string };

/** Отправка на все устройства пользователя. Мёртвые подписки удаляются. */
async function sendToUser(admin: ReturnType<typeof adminClient>, userId: string, payload: Payload) {
  const { data: subs } = await admin
    .from("push_subscriptions")
    .select("*")
    .eq("user_id", userId);

  if (!subs?.length) return 0;
  let sent = 0;

  for (const s of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload),
        { TTL: 3600, urgency: "normal" },
      );
      sent++;
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) {
        await admin.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
      } else {
        console.error("push failed", code, (err as Error).message);
      }
    }
  }
  return sent;
}

/** true, если такое уведомление ещё не отправляли */
async function claim(admin: ReturnType<typeof adminClient>, userId: string, kind: string, key: string) {
  const { error } = await admin.from("notification_log").insert({ user_id: userId, kind, key });
  return !error;
}

// ────────── evening/index.ts ──────────

// Вечернее напоминание: если дневной план по урону не выполнен — пуш.
// Дёргается расписанием pg_cron каждые 10 минут (supabase/cron.sql).
// Логика боя — та же, что в приложении (src/lib/game.js): weekFight и dailyPlan.

const OFF = 5 * 3600000; // Ташкент, UTC+5
const DAY = 86400000;
const WINDOW_MIN = 10;
const OVERHEAL = 0.5;

const localDay = (ms: number) => new Date(ms + OFF).toISOString().slice(0, 10);
const addDays = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
const weekStartOf = (d: string) => addDays(d, 1 - (new Date(Date.parse(d + "T00:00:00Z")).getUTCDay() || 7));
const minutesNow = (ms: number) => { const t = new Date(ms + OFF); return t.getUTCHours() * 60 + t.getUTCMinutes(); };
const toMin = (hhmm: string) => { const [h, m] = (hhmm || "21:00").split(":").map(Number); return h * 60 + (m || 0); };

type Hit = { kind: string; amount: number; shielded: boolean; at: string; day: string };
const signed = (h: Hit) => (h.kind === "good" ? h.amount : h.shielded ? 0 : -h.amount);

function fight(hits: Hit[], hp: number) {
  let dealt = 0;
  let killed = false;
  for (const h of [...hits].sort((a, b) => (a.at < b.at ? -1 : 1))) {
    if (killed) continue;
    dealt = Math.max(-hp * OVERHEAL, dealt + signed(h));
    if (dealt >= hp) { killed = true; dealt = hp; }
  }
  return { left: Math.max(0, Math.round(hp - dealt)), killed };
}

function leftLabel(ms: number) {
  const min = Math.floor(ms / 60000);
  const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60);
  return d > 0 ? `${d} д ${h} ч` : `${h} ч ${min % 60} мин`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const secret = Deno.env.get("CRON_SECRET");
  if (!secret || req.headers.get("x-cron-secret") !== secret) return json({ error: "forbidden" }, 403);

  const admin = adminClient();
  const now = Date.now();
  const today = localDay(now);
  const ws = weekStartOf(today);
  const nowMin = minutesNow(now);

  const { data: people } = await admin.from("profiles").select("id, reminder_on, reminder_time").eq("reminder_on", true);
  let sent = 0;

  for (const p of people ?? []) {
    const at = toMin(p.reminder_time);
    if (nowMin < at || nowMin >= at + WINDOW_MIN) continue;

    const { data: week } = await admin.from("weeks").select("*").eq("user_id", p.id).eq("week_start", ws).maybeSingle();
    if (!week) continue;
    const { data: hits } = await admin.from("hits").select("kind, amount, shielded, at, day").eq("user_id", p.id).eq("week_start", ws);
    const all = (hits ?? []) as Hit[];

    const total = fight(all, week.hp);
    if (total.killed) continue; // босс уже повержен — не дёргаем

    const before = fight(all.filter((h) => h.day < today), week.hp);
    const daysLeft = Math.max(1, 7 - Math.round((Date.parse(today) - Date.parse(ws)) / DAY));
    const plan = Math.ceil(before.left / daysLeft);
    const todayNet = all.filter((h) => h.day === today).reduce((s, h) => s + signed(h), 0);
    const need = plan - todayNet;
    if (need <= 0) continue;

    if (!(await claim(admin, p.id, "evening", today))) continue; // уже напоминали сегодня
    const end = Date.parse(addDays(ws, 7) + "T00:00:00Z") - OFF;
    sent += await sendToUser(admin, p.id, {
      title: `😈 ${week.boss_name || "Босс"} ещё жив`,
      body: `Сегодня нужно ещё ${need} урона по плану. До конца недели ${leftLabel(end - now)}, у босса ${total.left} здоровья.`,
      tag: `evening-${today}`,
    });
  }
  return json({ ok: true, sent });
});
