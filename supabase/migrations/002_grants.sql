-- =========================================================
--  Доступ приложения к таблицам.
--  В новых проектах Supabase таблицы не открыты для API по умолчанию.
--  Открываем только вошедшим пользователям (authenticated); что именно
--  каждый видит и меняет, по-прежнему решают правила RLS из 001.
--  Безопасно прогонять повторно.
-- =========================================================
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.profiles, public.categories, public.actions, public.hits,
  public.weeks, public.purchases, public.push_subscriptions
  to authenticated;
-- notification_log пишет только сервер — пользователям доступа нет
