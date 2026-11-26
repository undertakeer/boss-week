// Ключи Supabase. Они не секретные: доступ закрыт входом по паролю и правами RLS.
// Где взять: Supabase → Project Settings → API Keys.
//   url — Project URL, key — publishable-ключ (sb_publishable_…).
// Ключи service_role и sb_secret_… сюда НЕЛЬЗЯ: ими можно стереть всю базу.
window.CONFIG = {
  url: "ВСТАВЬТЕ_PROJECT_URL",
  key: "ВСТАВЬТЕ_PUBLISHABLE_KEY",
  // Публичный VAPID-ключ для пушей (секретная пара лежит вне репозитория)
  vapidPublicKey: "BFFuO_kaul1QakRD-Z6gTYmrK9XwrMG36-hjrlGG4mKpo4-wZ7ob6sWIIlj0CJqr0arzcWSQ5CuqUCIVB0LQ7Es"
};
