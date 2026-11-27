-- Босс недели: установка базы с нуля. Сгенерировано: npm run bundle:functions
-- Прогон: Supabase → SQL Editor → New query → вставить всё → Run. Повторный прогон безопасен.

-- ─────────── 001_init.sql ───────────
-- =========================================================
--  Босс недели — начальная схема.
--  Безопасно прогонять повторно: ничего не удаляет.
-- =========================================================

create extension if not exists pgcrypto;

-- ---------- профиль игрока ----------
create table if not exists public.profiles (
  id            uuid primary key references auth.users on delete cascade,
  display_name  text not null default '',
  onboarded     boolean not null default false,
  estimate      int not null default 0 check (estimate >= 0 and estimate <= 10000000),
  settings      jsonb not null default '{}'::jsonb,
  reminder_on   boolean not null default false,
  reminder_time text not null default '21:00' check (reminder_time ~ '^\d{2}:\d{2}$'),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ---------- категории ----------
create table if not exists public.categories (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  title      text not null check (length(btrim(title)) > 0 and length(title) <= 60),
  emoji      text not null default '',
  color      text not null default 'cyan',
  position   int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists categories_user_idx on public.categories (user_id);

-- ---------- действия ----------
create table if not exists public.actions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  kind        text not null check (kind in ('good', 'bad')),
  title       text not null check (length(btrim(title)) > 0 and length(title) <= 80),
  emoji       text not null default '',
  color       text not null default 'cyan',
  points      int not null check (points between 1 and 100000),
  category_id uuid references public.categories on delete set null,
  position    int not null default 0,
  archived    boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists actions_user_idx on public.actions (user_id);

-- ---------- отметки (удары и слабости) ----------
-- Название, эмодзи, категория и итоговый урон хранятся снимком: если потом
-- поменять очки или удалить действие, прошлые бои не пересчитаются.
create table if not exists public.hits (
  id          uuid primary key,
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  action_id   uuid references public.actions on delete set null,
  kind        text not null check (kind in ('good', 'bad')),
  title       text not null default '',
  emoji       text not null default '',
  category_id uuid,
  base        int not null check (base >= 0),
  mult        numeric(6, 2) not null default 1 check (mult > 0 and mult <= 10),
  combo       numeric(6, 2) not null default 1,
  amount      int not null check (amount >= 0),
  crit        boolean not null default false,
  quest       boolean not null default false,
  doubled     boolean not null default false,
  shielded    boolean not null default false,
  at          timestamptz not null,
  day         date not null,
  week_start  date not null,
  created_at  timestamptz not null default now()
);
create index if not exists hits_user_at_idx on public.hits (user_id, at);
create index if not exists hits_user_week_idx on public.hits (user_id, week_start);

-- ---------- недели боя ----------
-- Здоровье босса фиксируется в момент начала недели и больше не меняется.
create table if not exists public.weeks (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  week_start date not null,
  hp         int not null check (hp > 0),
  tier       int not null default 0 check (tier >= 0),
  days_total int not null default 7 check (days_total between 1 and 7),
  boss_name  text not null default '',
  created_at timestamptz not null default now(),
  primary key (user_id, week_start)
);

-- ---------- покупки в магазине ----------
create table if not exists public.purchases (
  id         uuid primary key,
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  kind       text not null check (kind in ('shield', 'double', 'freeze')),
  price      int not null check (price >= 0),
  day        date not null,
  created_at timestamptz not null default now()
);
create index if not exists purchases_user_idx on public.purchases (user_id);

-- ---------- пуши ----------
create table if not exists public.push_subscriptions (
  endpoint   text primary key,
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  p256dh     text not null,
  auth       text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

create table if not exists public.notification_log (
  user_id uuid not null references auth.users on delete cascade,
  kind    text not null,
  key     text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, kind, key)
);

-- =========================================================
--  Права (RLS): каждый видит и меняет только своё
-- =========================================================
alter table public.profiles           enable row level security;
alter table public.categories         enable row level security;
alter table public.actions            enable row level security;
alter table public.hits               enable row level security;
alter table public.weeks              enable row level security;
alter table public.purchases          enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notification_log   enable row level security;

drop policy if exists "profiles own" on public.profiles;
create policy "profiles own" on public.profiles
  for all using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "categories own" on public.categories;
create policy "categories own" on public.categories
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "actions own" on public.actions;
create policy "actions own" on public.actions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Отметки: читать и добавлять свои; удалять — только из текущей недели.
-- Прошлые недели закрыты, иначе можно было бы переписать исход боя.
drop policy if exists "hits select" on public.hits;
create policy "hits select" on public.hits
  for select using (user_id = auth.uid());
drop policy if exists "hits insert" on public.hits;
create policy "hits insert" on public.hits
  for insert with check (user_id = auth.uid());
drop policy if exists "hits delete" on public.hits;
create policy "hits delete" on public.hits
  for delete using (
    user_id = auth.uid()
    and week_start >= date_trunc('week', now() at time zone 'Asia/Tashkent')::date
  );

-- Недели: создать и читать. Менять здоровье задним числом нельзя.
drop policy if exists "weeks select" on public.weeks;
create policy "weeks select" on public.weeks
  for select using (user_id = auth.uid());
drop policy if exists "weeks insert" on public.weeks;
create policy "weeks insert" on public.weeks
  for insert with check (user_id = auth.uid());

drop policy if exists "purchases select" on public.purchases;
create policy "purchases select" on public.purchases
  for select using (user_id = auth.uid());
drop policy if exists "purchases insert" on public.purchases;
create policy "purchases insert" on public.purchases
  for insert with check (user_id = auth.uid());

drop policy if exists "push own" on public.push_subscriptions;
create policy "push own" on public.push_subscriptions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- notification_log пишет только сервер (функция с полными правами),
-- политик для пользователей нет намеренно.

-- =========================================================
--  Профиль создаётся сам при регистрации
-- =========================================================
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- профили тех, кто зарегистрировался до появления триггера
insert into public.profiles (id, display_name)
select u.id, split_part(u.email, '@', 1) from auth.users u
on conflict (id) do nothing;


-- ─────────── 002_grants.sql ───────────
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

