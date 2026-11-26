// notify — собрано из notify/index.ts и _shared/push.ts.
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

// ────────── notify/index.ts ──────────

// Проверка связи: пуш самому себе. Вызывается из приложения кнопкой «Проверить».


Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const anon = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("PUBLISHABLE_KEY")!,
      { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }, auth: { persistSession: false } },
    );
    const { data } = await anon.auth.getUser();
    const uid = data?.user?.id;
    if (!uid) return json({ error: "unauthorized" }, 401);

    const sent = await sendToUser(adminClient(), uid, {
      title: "⚔️ Проверка связи",
      body: "Уведомления работают. Вечером босс напомнит о себе, если план не выполнен.",
      tag: "test",
    });
    if (!sent) return json({ error: "На это устройство подписка не найдена — включите уведомления заново" }, 404);
    return json({ ok: true, sent });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
