-- =====================================================================
-- dailyOS 임시 수정 SQL (운영 DB 갱신용)
--
-- 역할: 이미 쓰고 있는 DB에 "이번에 바뀐 부분"만 반영한다.
-- 규칙: 1) 구조를 바꿀 때 schema.sql(최종 모습)과 이 파일(변경분)을 함께 고친다.
--       2) 운영 DB에 적용했으면 이 파일을 비워 아래 "다음 변경" 틀만 남긴다.
--       3) 기존 데이터를 지우거나 덮어쓰지 않는다. 여러 번 실행해도 결과가 같게 쓴다.
--
-- 이번 변경: 2026-12-24 Life OS 시스템 확장
--   - 활동 기분, 하루 체크인
--   - 운동 세트·루틴·종목, 운동 세션 확장(제목·종료 시간·RPE·칼로리·심박), 운동 유형 확장
--   - 프로젝트, 하위·반복 할 일, 습관
--   - 회고
--   - 활동 카테고리 수정 정책, Data API 권한
-- 적용 대상: 2026-12-24 이전 구조(기존 schema.sql)를 쓰는 DB
-- 적용 상태: 미적용
-- =====================================================================

-- 활동 기분(1~5)
alter table public.life_activities
  add column if not exists mood smallint check (mood is null or mood between 1 and 5);

-- 운동 세션 확장
alter table public.workout_sessions
  add column if not exists title text,
  add column if not exists end_time time,
  add column if not exists rpe numeric(3, 1) check (rpe is null or (rpe >= 1 and rpe <= 10)),
  add column if not exists calories integer check (calories is null or calories >= 0),
  add column if not exists avg_heart_rate integer check (avg_heart_rate is null or avg_heart_rate > 0),
  add column if not exists template_id uuid;

-- 운동 유형 확장: 기존 값(running, stretching, bodyweight, weight, etc)은 모두 새 목록에 들어 있다.
alter table public.workout_sessions drop constraint if exists workout_sessions_type_check;
alter table public.workout_sessions
  add constraint workout_sessions_type_check check (type in ('running', 'stretching', 'bodyweight', 'weight', 'cycling', 'swimming', 'hiking', 'sports', 'etc'));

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

-- 할 일 시스템: 프로젝트, 하위 할 일, 반복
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

alter table public.tasks
  add column if not exists project_id uuid references public.projects(id) on delete set null,
  add column if not exists parent_task_id uuid references public.tasks(id) on delete cascade,
  add column if not exists recurrence text check (recurrence is null or recurrence in ('daily', 'weekdays', 'weekly', 'monthly')),
  add column if not exists recurrence_days smallint[],
  add column if not exists recurrence_until date,
  add column if not exists estimate_minutes integer check (estimate_minutes is null or estimate_minutes > 0),
  add column if not exists tags text[] not null default '{}';

-- 습관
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

-- 하루 체크인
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

-- 회고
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

-- 인덱스
create index if not exists projects_user_status_idx on public.projects(user_id, status, sort_order);
create index if not exists tasks_user_project_idx on public.tasks(user_id, project_id);
create index if not exists tasks_parent_idx on public.tasks(parent_task_id);
create index if not exists daily_checkins_user_date_idx on public.daily_checkins(user_id, checkin_date desc);
create index if not exists workout_sets_session_idx on public.workout_sets(session_id, set_order);
create index if not exists workout_sets_user_exercise_idx on public.workout_sets(user_id, exercise_name, created_at desc);
create index if not exists workout_templates_user_idx on public.workout_templates(user_id, updated_at desc);
create index if not exists exercises_user_name_idx on public.exercises(user_id, name);
create index if not exists habits_user_idx on public.habits(user_id, is_archived, sort_order);
create index if not exists habit_logs_user_date_idx on public.habit_logs(user_id, log_date desc);
create index if not exists reviews_user_period_idx on public.reviews(user_id, kind, period_start desc);

-- 새 테이블의 updated_at 트리거와 RLS
do $$
declare
  t text;
begin
  foreach t in array array['projects', 'daily_checkins', 'workout_sets', 'workout_templates', 'exercises', 'habits', 'reviews'] loop
    execute format('drop trigger if exists set_%1$s_updated_at on public.%1$I', t);
    execute format('create trigger set_%1$s_updated_at before update on public.%1$I for each row execute function public.set_updated_at()', t);
  end loop;

  foreach t in array array['projects', 'daily_checkins', 'workout_sets', 'workout_templates', 'exercises', 'habits', 'habit_logs', 'reviews'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', 'Users can read own ' || t, t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = auth.uid())', 'Users can read own ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'Users can insert own ' || t, t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = auth.uid())', 'Users can insert own ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'Users can update own ' || t, t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', 'Users can update own ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'Users can delete own ' || t, t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = auth.uid())', 'Users can delete own ' || t, t);
  end loop;
end;
$$;

-- 활동 카테고리 수정 정책(기존에는 없었음)
drop policy if exists "Users can update own activity categories" on public.activity_categories;
create policy "Users can update own activity categories"
on public.activity_categories for update
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

-- Data API 권한(새 테이블 포함)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

notify pgrst, 'reload schema';

-- =====================================================================
-- 다음 변경 틀 (적용 후 위 내용을 지우고 이 틀만 남긴다)
--
-- -- 이번 변경: YYYY-MM-DD 무엇을 바꾸는지
-- -- 적용 대상: 직전 schema.sql 구조
-- -- 적용 상태: 미적용
-- -- (변경 SQL: add column if not exists / create table if not exists 등 다시 실행해도 안전하게)
-- -- notify pgrst, 'reload schema';
-- =====================================================================
