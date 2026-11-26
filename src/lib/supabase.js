import { createClient } from "@supabase/supabase-js";

const cfg = window.CONFIG || {};

/** config.js ещё не заполнен ключами проекта */
export const NOT_CONFIGURED = !cfg.url || !cfg.key || cfg.url.startsWith("ВСТАВЬТЕ") || cfg.key.startsWith("ВСТАВЬТЕ");

export const supabase = createClient(
  NOT_CONFIGURED ? "https://not-configured.supabase.co" : cfg.url,
  NOT_CONFIGURED ? "sb_publishable_not_configured" : cfg.key,
  { auth: { persistSession: true, autoRefreshToken: true, storageKey: "boss-week-auth" } },
);

export const VAPID_PUBLIC_KEY = cfg.vapidPublicKey || "";
