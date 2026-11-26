/* Ошибки базы — человеческим языком. Отсутствующая таблица или колонка
   значит одно: база отстала от приложения, нужно прогнать SQL. */

export function isNetworkError(err) {
  if (!err) return false;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const msg = String(err.message || err);
  if (err.code && /^[0-9A-Z]{5}$/.test(err.code)) return false;
  return /failed to fetch|networkerror|load failed|network request failed|fetch failed|timeout|offline/i.test(msg);
}

export function humanError(err) {
  if (!err) return "Неизвестная ошибка";
  const code = err.code || "";
  const msg = String(err.message || err);
  if (isNetworkError(err)) return "Нет интернета — отметка сохранится и уедет, когда связь появится";
  if (code === "42P01" || /relation .* does not exist|Could not find the table/i.test(msg))
    return "База отстала от приложения: таблицы нет. Прогоните supabase/apply.sql в SQL Editor Supabase";
  if (code === "42703" || code === "PGRST204" || /column .* does not exist|Could not find the .* column/i.test(msg))
    return "База отстала от приложения: нет колонки. Прогоните последний файл из supabase/migrations";
  if (code === "23514") return "База не приняла значение (не прошла проверка). Прогоните последние миграции или проверьте число";
  if (code === "42501" || /row-level security|permission denied/i.test(msg))
    return "База не пустила запись: нет прав. Проверьте, что прогнан supabase/apply.sql целиком";
  if (code === "23505") return "Такая запись уже есть";
  if (/JWT|token/i.test(msg)) return "Сессия устарела — выйдите и войдите заново";
  return msg;
}
