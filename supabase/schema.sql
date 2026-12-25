-- =====================================================================
-- dailyOS 전체 데이터 구조 (기준 파일)
--
-- 역할: 빈 Supabase 프로젝트에서 이 파일 하나를 실행하면 현재 dailyOS의
--       테이블, 제약, 인덱스, 함수, 트리거, RLS, 권한, 스토리지가 모두 만들어진다.
-- 규칙: 구조가 바뀔 때마다 이 파일을 "최종 모습"으로 고친다.
--       기존 운영 DB에 바뀐 부분만 반영하는 SQL은 supabase/patch.sql에 따로 쓴다.
-- 실행: Supabase Dashboard > SQL Editor에 전체를 붙여 넣고 실행한다.
--       다시 실행해도 오류 없이 끝나지만, 기존 DB 갱신 용도로는 patch.sql을 쓴다.
-- 기준일: 2026-12-26
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- 공통 함수
-- ---------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- =====================================================================
-- 1. 계정
-- =====================================================================

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text not null default '',
  gender text not null default 'prefer_not_to_say' check (gender in ('male', 'female', 'other', 'prefer_not_to_say')),
  birth_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 가입 시 프로필 자동 생성
create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id, email, full_name, gender, birth_date)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(nullif(new.raw_user_meta_data ->> 'gender', ''), 'prefer_not_to_say'),
    nullif(new.raw_user_meta_data ->> 'birth_date', '')::date
  )
  on conflict (user_id) do update
  set
    email = excluded.email,
    full_name = excluded.full_name,
    gender = excluded.gender,
    birth_date = excluded.birth_date,
    updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
after insert on auth.users
for each row execute function public.handle_new_user_profile();

-- =====================================================================
-- 2. 계획: 프로젝트, 할 일, 일정·이벤트
-- =====================================================================

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  area text,
  color text,
  status text not null default 'active' check (status in ('active', 'paused', 'done', 'archived')),
  memo text,
  target_date date,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  status text not null default 'todo' check (status in ('todo', 'inProgress', 'done', 'skipped')),
  priority text not null default 'normal' check (priority in ('high', 'normal', 'low')),
  scheduled_date date not null,
  due_date date,
  start_time time,
  end_time time,
  is_all_day boolean not null default true,
  completed_at timestamptz,
  deferred_count integer not null default 0 check (deferred_count >= 0),
  memo text,
  expense_amount numeric(12, 0) check (expense_amount is null or expense_amount >= 0),
  companions text,
  place_name text,
  place_provider_name text,
  place_address text,
  place_latitude numeric(10, 7),
  place_longitude numeric(10, 7),
  place_provider_id text,
  place_phone text,
  place_category text,
  place_url text,
  project_id uuid references public.projects(id) on delete set null,
  parent_task_id uuid references public.tasks(id) on delete cascade,
  recurrence text check (recurrence is null or recurrence in ('daily', 'weekdays', 'weekly', 'monthly')),
  recurrence_days smallint[],
  recurrence_until date,
  estimate_minutes integer check (estimate_minutes is null or estimate_minutes > 0),
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_date date not null,
  end_date date,
  event_time time,
  end_time time,
  is_all_day boolean not null default true,
  type text not null default 'schedule' check (type in ('schedule', 'todo', 'event', 'health', 'weight', 'expense')),
  title text not null,
  meta text not null default '',
  expense_amount numeric(12, 0) check (expense_amount is null or expense_amount >= 0),
  companions text,
  place_name text,
  place_provider_name text,
  place_address text,
  place_latitude numeric(10, 7),
  place_longitude numeric(10, 7),
  place_provider_id text,
  place_phone text,
  place_category text,
  place_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- =====================================================================
-- 3. 하루 기록: 활동, 하루기록, 사진, 체크인
-- =====================================================================

create table if not exists public.life_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_date date not null,
  start_time time,
  end_time time,
  is_all_day boolean not null default false,
  title text not null,
  memo text,
  category text,
  food text,
  expense_amount numeric(12, 0) check (expense_amount is null or expense_amount >= 0),
  companions text,
  place_name text,
  place_provider_name text,
  place_address text,
  place_latitude numeric(10, 7),
  place_longitude numeric(10, 7),
  place_provider_id text,
  start_place_name text,
  start_place_address text,
  start_place_latitude numeric(10, 7),
  start_place_longitude numeric(10, 7),
  start_place_provider_name text,
  start_place_provider_id text,
  end_place_name text,
  end_place_address text,
  end_place_latitude numeric(10, 7),
  end_place_longitude numeric(10, 7),
  end_place_provider_name text,
  end_place_provider_id text,
  transport_mode text,
  source_type text check (source_type is null or source_type in ('schedule', 'todo', 'event')),
  source_id text,
  source_title text,
  mood smallint check (mood is null or mood between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.activity_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table if not exists public.daily_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  content text not null,
  linked_target_type text,
  linked_target_id uuid,
  linked_target_title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint daily_logs_linked_target_type_check check (linked_target_type is null or linked_target_type in ('schedule', 'todo', 'event', 'activity'))
);

create table if not exists public.life_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  photo_date date not null,
  file_name text not null,
  file_path text not null,
  mime_type text,
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  width integer check (width is null or width > 0),
  height integer check (height is null or height > 0),
  duration_seconds numeric(10, 3) check (duration_seconds is null or duration_seconds >= 0),
  caption text,
  linked_target_type text,
  linked_target_id uuid,
  linked_target_title text,
  taken_at timestamptz,
  latitude numeric(10, 7),
  longitude numeric(10, 7),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, file_path),
  constraint life_photos_linked_target_type_check check (linked_target_type is null or linked_target_type in ('schedule', 'todo', 'event', 'activity'))
);

-- 하루 체크인: 기분·에너지·스트레스·집중·수면 질(1~5)
create table if not exists public.daily_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  checkin_date date not null,
  mood smallint check (mood is null or mood between 1 and 5),
  energy smallint check (energy is null or energy between 1 and 5),
  stress smallint check (stress is null or stress between 1 and 5),
  focus smallint check (focus is null or focus between 1 and 5),
  sleep_quality smallint check (sleep_quality is null or sleep_quality between 1 and 5),
  highlight text,
  note text,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, checkin_date)
);

-- =====================================================================
-- 4. 건강·운동
-- =====================================================================

create table if not exists public.weight_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  record_date date not null,
  weight_kg numeric(5, 2) not null check (weight_kg > 0),
  measured_fasted boolean not null default true,
  measured_at time,
  muscle_mass_kg numeric(5, 2) check (muscle_mass_kg is null or muscle_mass_kg > 0),
  body_fat_percent numeric(5, 2) check (body_fat_percent is null or body_fat_percent >= 0),
  memo text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, record_date)
);

create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workout_date date not null,
  type text not null,
  condition text not null default 'normal' check (condition in ('good', 'normal', 'low')),
  start_time time,
  is_all_day boolean not null default true,
  duration_minutes integer not null check (duration_minutes > 0),
  duration_seconds integer check (duration_seconds is null or duration_seconds > 0),
  distance_km numeric(7, 2) check (distance_km is null or distance_km > 0),
  memo text,
  title text,
  end_time time,
  rpe numeric(3, 1) check (rpe is null or (rpe >= 1 and rpe <= 10)),
  calories integer check (calories is null or calories >= 0),
  avg_heart_rate integer check (avg_heart_rate is null or avg_heart_rate > 0),
  template_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workout_sessions_type_check check (type in ('running', 'stretching', 'bodyweight', 'weight', 'cycling', 'swimming', 'hiking', 'sports', 'etc'))
);

create table if not exists public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  exercise_name text not null,
  set_order integer not null default 1 check (set_order > 0),
  weight_kg numeric(6, 2) check (weight_kg is null or weight_kg >= 0),
  reps integer check (reps is null or reps >= 0),
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  distance_km numeric(7, 2) check (distance_km is null or distance_km >= 0),
  rpe numeric(3, 1) check (rpe is null or (rpe >= 1 and rpe <= 10)),
  is_warmup boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workout_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  workout_type text not null default 'weight',
  items jsonb not null default '[]'::jsonb,
  memo text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  muscle_group text,
  measure text not null default 'weight_reps' check (measure in ('weight_reps', 'reps', 'time', 'distance')),
  memo text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name)
);

-- =====================================================================
-- 5. 습관
-- =====================================================================

create table if not exists public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  icon text,
  color text,
  schedule_days smallint[],
  target_per_week integer not null default 7 check (target_per_week between 1 and 7),
  is_archived boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  habit_id uuid not null references public.habits(id) on delete cascade,
  log_date date not null,
  value numeric(10, 2) not null default 1,
  memo text,
  created_at timestamptz not null default now(),
  unique (habit_id, log_date)
);

-- 오늘의 집중: 날짜마다 꼭 끝낼 할 일 최대 3개(할 일 id 목록)
create table if not exists public.daily_focus (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  focus_date date not null,
  task_ids text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, focus_date)
);

-- =====================================================================
-- 6. 돈: 지출(활동·계획에서 파생), 수입
-- =====================================================================

create table if not exists public.expense_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  expense_date date not null,
  title text not null,
  amount numeric(12, 0) not null check (amount > 0),
  category text not null default 'etc' check (category in ('food', 'transport', 'shopping', 'housing', 'health', 'culture', 'education', 'etc')),
  memo text,
  target_type text not null,
  target_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- recurring: 반복 지출 규칙이 그 달에 만든 지출(target_id는 규칙·달로 정해지는 고정 UUID)
  constraint expense_records_target_type_check check (target_type in ('schedule', 'todo', 'event', 'activity', 'recurring'))
);

-- 반복 지출: 매달 같은 날 나가는 돈. 결제일이 지나면 앱이 expense_records에 그 달 지출을 만든다.
create table if not exists public.recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  amount numeric(12, 0) not null check (amount > 0),
  category text not null default 'etc' check (category in ('food', 'transport', 'shopping', 'housing', 'health', 'culture', 'education', 'etc')),
  day_of_month smallint not null check (day_of_month between 1 and 31),
  start_month text not null check (start_month ~ '^[0-9]{4}-[0-9]{2}$'),
  end_month text check (end_month is null or end_month ~ '^[0-9]{4}-[0-9]{2}$'),
  last_posted_month text check (last_posted_month is null or last_posted_month ~ '^[0-9]{4}-[0-9]{2}$'),
  memo text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.income_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  income_date date not null,
  title text not null,
  amount numeric(12, 0) not null check (amount > 0),
  category text not null default 'etc' check (category in ('salary', 'business', 'investment', 'gift', 'refund', 'side', 'etc')),
  memo text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- =====================================================================
-- 7. 사람·장소
-- =====================================================================

create table if not exists public.people (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  memo text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name)
);

create table if not exists public.saved_places (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  place_key text not null,
  name text not null,
  provider_name text,
  address text not null default '',
  latitude numeric(10, 7) not null,
  longitude numeric(10, 7) not null,
  provider_place_id text,
  phone text,
  category text,
  url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, place_key)
);

-- NAVER 장소 확인 결과 캐시
create table if not exists public.place_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  place_key text not null,
  status text not null check (status in ('verified', 'unverified')),
  checked_at timestamptz not null default now(),
  matched_name text,
  matched_address text,
  created_at timestamptz not null default now(),
  unique (user_id, place_key)
);

-- =====================================================================
-- 8. 회고
-- =====================================================================

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('week', 'month', 'year', 'custom')),
  period_start date not null,
  period_end date not null,
  title text not null default '',
  content text not null default '',
  ai_draft text,
  metrics jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, kind, period_start)
);

-- 목표: 지표마다 하나(운동 횟수·할 일 완료·평균 수면은 주, 지출 예산은 월)
create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  metric text not null check (metric in ('workouts', 'spend', 'sleep', 'tasks')),
  period text not null check (period in ('week', 'month')),
  target numeric(12, 1) not null check (target >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, metric)
);

-- AI 사용량: 사용자별 하루 요청 수(비용 보호). 직접 쓰지 못하고 consume_ai_quota로만 올린다.
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_date date not null,
  request_count integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, usage_date)
);

create or replace function public.consume_ai_quota(daily_limit integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'Asia/Seoul')::date;
  used integer;
begin
  if uid is null then
    return false;
  end if;
  insert into public.ai_usage (user_id, usage_date, request_count)
  values (uid, today, 0)
  on conflict (user_id, usage_date) do nothing;

  update public.ai_usage
  set request_count = request_count + 1, updated_at = now()
  where user_id = uid and usage_date = today and request_count < daily_limit
  returning request_count into used;

  return used is not null;
end;
$$;

revoke all on function public.consume_ai_quota(integer) from public, anon;
grant execute on function public.consume_ai_quota(integer) to authenticated;

-- =====================================================================
-- 9. 인덱스
-- =====================================================================

create index if not exists profiles_email_idx on public.profiles(email);
create index if not exists projects_user_status_idx on public.projects(user_id, status, sort_order);
create index if not exists tasks_user_scheduled_idx on public.tasks(user_id, scheduled_date);
create index if not exists tasks_user_due_idx on public.tasks(user_id, due_date);
create index if not exists tasks_user_project_idx on public.tasks(user_id, project_id);
create index if not exists tasks_parent_idx on public.tasks(parent_task_id);
create index if not exists calendar_events_user_date_idx on public.calendar_events(user_id, event_date);
create index if not exists calendar_events_user_type_date_idx on public.calendar_events(user_id, type, event_date);
create index if not exists life_activities_user_date_idx on public.life_activities(user_id, activity_date, start_time, created_at desc);
create index if not exists life_activities_user_source_idx on public.life_activities(user_id, source_type, source_id);
create index if not exists activity_categories_user_name_idx on public.activity_categories(user_id, name);
create index if not exists daily_logs_user_date_idx on public.daily_logs(user_id, log_date, created_at desc);
create index if not exists life_photos_user_date_idx on public.life_photos(user_id, photo_date, created_at desc);
create index if not exists daily_checkins_user_date_idx on public.daily_checkins(user_id, checkin_date desc);
create index if not exists weight_records_user_date_idx on public.weight_records(user_id, record_date desc);
create index if not exists workout_sessions_user_date_idx on public.workout_sessions(user_id, workout_date desc);
create index if not exists workout_sets_session_idx on public.workout_sets(session_id, set_order);
create index if not exists workout_sets_user_exercise_idx on public.workout_sets(user_id, exercise_name, created_at desc);
create index if not exists workout_templates_user_idx on public.workout_templates(user_id, updated_at desc);
create index if not exists exercises_user_name_idx on public.exercises(user_id, name);
create index if not exists habits_user_idx on public.habits(user_id, is_archived, sort_order);
create index if not exists habit_logs_user_date_idx on public.habit_logs(user_id, log_date desc);
create index if not exists expense_records_user_date_idx on public.expense_records(user_id, expense_date desc);
create unique index if not exists expense_records_user_target_unique_idx on public.expense_records(user_id, target_type, target_id) where target_type is not null and target_id is not null;
create index if not exists recurring_expenses_user_idx on public.recurring_expenses(user_id, day_of_month);
create index if not exists income_records_user_date_idx on public.income_records(user_id, income_date desc);
create index if not exists people_user_name_idx on public.people(user_id, name);
create index if not exists saved_places_user_name_idx on public.saved_places(user_id, name);
create index if not exists place_verifications_user_status_idx on public.place_verifications(user_id, status, checked_at desc);
create index if not exists reviews_user_period_idx on public.reviews(user_id, kind, period_start desc);

-- =====================================================================
-- 10. 트리거
-- =====================================================================

-- updated_at 자동 갱신 (updated_at 컬럼이 있는 테이블만)
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'projects', 'tasks', 'calendar_events', 'life_activities', 'daily_logs', 'life_photos',
    'daily_checkins', 'weight_records', 'workout_sessions', 'workout_sets', 'workout_templates', 'exercises',
    'habits', 'daily_focus', 'expense_records', 'recurring_expenses', 'income_records', 'people', 'saved_places', 'reviews', 'goals'
  ] loop
    execute format('drop trigger if exists set_%1$s_updated_at on public.%1$I', t);
    execute format('create trigger set_%1$s_updated_at before update on public.%1$I for each row execute function public.set_updated_at()', t);
  end loop;
end;
$$;

-- 계획·활동을 지우면 연결된 지출도 지운다.
create or replace function public.delete_linked_expenses_for_record()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_table_name = 'tasks' then
    delete from public.expense_records
    where user_id = old.user_id and target_type = 'todo' and target_id = old.id;
  elsif tg_table_name = 'calendar_events' then
    delete from public.expense_records
    where user_id = old.user_id and target_type in ('event', 'schedule') and target_id = old.id;
  elsif tg_table_name = 'life_activities' then
    delete from public.expense_records
    where user_id = old.user_id and target_type = 'activity' and target_id = old.id;
  end if;

  return old;
end;
$$;

drop trigger if exists delete_task_linked_expenses on public.tasks;
create trigger delete_task_linked_expenses
after delete on public.tasks
for each row execute function public.delete_linked_expenses_for_record();

drop trigger if exists delete_event_linked_expenses on public.calendar_events;
create trigger delete_event_linked_expenses
after delete on public.calendar_events
for each row execute function public.delete_linked_expenses_for_record();

drop trigger if exists delete_activity_linked_expenses on public.life_activities;
create trigger delete_activity_linked_expenses
after delete on public.life_activities
for each row execute function public.delete_linked_expenses_for_record();

-- =====================================================================
-- 11. RLS: 모든 사용자 테이블은 본인 행(user_id = auth.uid())만 읽고 쓴다.
--     정책 이름은 "Users can <read|insert|update|delete> own <라벨>" 규칙을 따른다.
-- =====================================================================

do $$
declare
  item text[];
  t text;
  label text;
begin
  foreach item slice 1 in array array[
    ['profiles', 'profile'],
    ['projects', 'projects'],
    ['tasks', 'tasks'],
    ['calendar_events', 'calendar events'],
    ['life_activities', 'life activities'],
    ['activity_categories', 'activity categories'],
    ['daily_logs', 'daily logs'],
    ['life_photos', 'life photos'],
    ['daily_checkins', 'daily_checkins'],
    ['weight_records', 'weight records'],
    ['workout_sessions', 'workout sessions'],
    ['workout_sets', 'workout_sets'],
    ['workout_templates', 'workout_templates'],
    ['exercises', 'exercises'],
    ['habits', 'habits'],
    ['habit_logs', 'habit_logs'],
    ['daily_focus', 'daily focus'],
    ['expense_records', 'expense records'],
    ['recurring_expenses', 'recurring expenses'],
    ['income_records', 'income records'],
    ['people', 'people'],
    ['saved_places', 'saved places'],
    ['place_verifications', 'place verifications'],
    ['reviews', 'reviews'],
    ['goals', 'goals']
  ] loop
    t := item[1];
    label := item[2];
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', 'Users can read own ' || label, t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = auth.uid())', 'Users can read own ' || label, t);
    execute format('drop policy if exists %I on public.%I', 'Users can insert own ' || label, t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = auth.uid())', 'Users can insert own ' || label, t);
    execute format('drop policy if exists %I on public.%I', 'Users can update own ' || label, t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', 'Users can update own ' || label, t);
    execute format('drop policy if exists %I on public.%I', 'Users can delete own ' || label, t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = auth.uid())', 'Users can delete own ' || label, t);
  end loop;
end;
$$;

-- =====================================================================
-- 12. Data API 권한
-- =====================================================================

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- ai_usage는 본인 사용량을 읽기만 한다(올리기는 consume_ai_quota만).
alter table public.ai_usage enable row level security;
drop policy if exists "Users can read own ai usage" on public.ai_usage;
create policy "Users can read own ai usage" on public.ai_usage for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.ai_usage from authenticated;

-- =====================================================================
-- 13. 스토리지: 사진·영상 (경로 첫 폴더 = 사용자 id)
-- =====================================================================

insert into storage.buckets (id, name, public)
values ('life-media', 'life-media', false)
on conflict (id) do nothing;

drop policy if exists "life_media_select_own" on storage.objects;
create policy "life_media_select_own"
on storage.objects for select
using (bucket_id = 'life-media' and (select auth.uid())::text = (storage.foldername(name))[1]);

drop policy if exists "life_media_insert_own" on storage.objects;
create policy "life_media_insert_own"
on storage.objects for insert
with check (bucket_id = 'life-media' and (select auth.uid())::text = (storage.foldername(name))[1]);

drop policy if exists "life_media_update_own" on storage.objects;
create policy "life_media_update_own"
on storage.objects for update
using (bucket_id = 'life-media' and (select auth.uid())::text = (storage.foldername(name))[1])
with check (bucket_id = 'life-media' and (select auth.uid())::text = (storage.foldername(name))[1]);

drop policy if exists "life_media_delete_own" on storage.objects;
create policy "life_media_delete_own"
on storage.objects for delete
using (bucket_id = 'life-media' and (select auth.uid())::text = (storage.foldername(name))[1]);

notify pgrst, 'reload schema';
