-- =========================================================
--  Расписание вечернего напоминания.
--  Запускать в SQL Editor ПОСЛЕ того, как выложена функция evening
--  и заданы её секреты (README → «Напоминания»).
--
--  Перед запуском замените ДВА значения прямо в SQL Editor
--  (в этот файл реальные значения НЕ вписывать — репозиторий публичный):
--    ВАШ_PROJECT_REF — из адреса проекта https://ВАШ_PROJECT_REF.supabase.co
--    ВАШ_CRON_SECRET — то же, что в секрете CRON_SECRET у функций
-- =========================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('boss-week-evening')
where exists (select 1 from cron.job where jobname = 'boss-week-evening');

select cron.schedule(
  'boss-week-evening',
  '*/10 * * * *',
  $$
  select net.http_post(
    url     := 'https://ВАШ_PROJECT_REF.supabase.co/functions/v1/evening',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'ВАШ_CRON_SECRET'),
    body    := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $$
);

-- раз в сутки чистим журнал отправленных напоминаний
select cron.unschedule('boss-week-cleanup')
where exists (select 1 from cron.job where jobname = 'boss-week-cleanup');
select cron.schedule('boss-week-cleanup', '23 3 * * *',
  $$ delete from public.notification_log where sent_at < now() - interval '30 days'; $$);

-- Проверить:       select * from cron.job;
-- Последние пуски: select * from cron.job_run_details order by start_time desc limit 20;
