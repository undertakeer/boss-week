// Проверка связи: пуш самому себе. Вызывается из приложения кнопкой «Проверить».
import { createClient } from "npm:@supabase/supabase-js@2.58.0";
import { adminClient, cors, json, sendToUser } from "../_shared/push.ts";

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
