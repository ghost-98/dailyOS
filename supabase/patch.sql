-- =====================================================================
-- dailyOS 임시 수정 SQL (운영 DB 갱신용)
--
-- 역할: 이미 쓰고 있는 DB에 "이번에 바뀐 부분"만 반영한다.
-- 규칙: 1) 구조를 바꿀 때 schema.sql(최종 모습)과 이 파일(변경분)을 함께 고친다.
--       2) 운영 DB에 적용했으면 이 파일을 비워 아래 "다음 변경" 틀만 남긴다.
--       3) 기존 데이터를 지우거나 덮어쓰지 않는다. 여러 번 실행해도 결과가 같게 쓴다.
--
-- 적용할 변경이 있다: 2026-12-25 목표(goals)·AI 사용량(ai_usage), 2026-12-26 반복 지출(recurring_expenses)·오늘의 집중(daily_focus).
--   (직전 변경: 2026-12-24 할 일 '안 함', 적용 완료) 위에서부터 차례로 한 번에 실행하면 된다.
-- =====================================================================

-- 다음 변경 틀
--
-- -- 이번 변경: YYYY-MM-DD 무엇을 바꾸는지
-- -- 적용 대상: 직전 schema.sql 구조
-- -- 적용 상태: 미적용
-- -- (변경 SQL: add column if not exists / create table if not exists 등 다시 실행해도 안전하게)
-- -- notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 이번 변경: 2026-12-25 목표(goals)와 AI 사용량 상한(ai_usage, consume_ai_quota)
-- 적용 대상: 2026-12-24 schema.sql 구조
-- 적용 상태: 미적용
-- 기존 테이블·데이터는 바꾸지 않는다. 새 테이블과 함수만 추가하며 여러 번 실행해도 안전하다.
-- ---------------------------------------------------------------------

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

drop trigger if exists set_goals_updated_at on public.goals;
create trigger set_goals_updated_at before update on public.goals for each row execute function public.set_updated_at();

alter table public.goals enable row level security;
drop policy if exists "Users can read own goals" on public.goals;
create policy "Users can read own goals" on public.goals for select to authenticated using (user_id = auth.uid());
drop policy if exists "Users can insert own goals" on public.goals;
create policy "Users can insert own goals" on public.goals for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "Users can update own goals" on public.goals;
create policy "Users can update own goals" on public.goals for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "Users can delete own goals" on public.goals;
create policy "Users can delete own goals" on public.goals for delete to authenticated using (user_id = auth.uid());
grant select, insert, update, delete on public.goals to authenticated;

create table if not exists public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_date date not null,
  request_count integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, usage_date)
);

alter table public.ai_usage enable row level security;
drop policy if exists "Users can read own ai usage" on public.ai_usage;
create policy "Users can read own ai usage" on public.ai_usage for select to authenticated using (user_id = auth.uid());
grant select on public.ai_usage to authenticated;
revoke insert, update, delete on public.ai_usage from authenticated;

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

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 이번 변경: 2026-12-26 반복 지출(recurring_expenses)
-- 적용 대상: 2026-12-25 schema.sql 구조
-- 적용 상태: 미적용
-- 새 테이블을 추가하고, 지출 연결 종류에 'recurring'을 허용한다(허용 범위만 넓힌다).
-- 기존 지출·데이터는 바꾸지 않으며 여러 번 실행해도 안전하다.
-- ---------------------------------------------------------------------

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

create index if not exists recurring_expenses_user_idx on public.recurring_expenses(user_id, day_of_month);

drop trigger if exists set_recurring_expenses_updated_at on public.recurring_expenses;
create trigger set_recurring_expenses_updated_at before update on public.recurring_expenses for each row execute function public.set_updated_at();

alter table public.recurring_expenses enable row level security;
drop policy if exists "Users can read own recurring expenses" on public.recurring_expenses;
create policy "Users can read own recurring expenses" on public.recurring_expenses for select to authenticated using (user_id = auth.uid());
drop policy if exists "Users can insert own recurring expenses" on public.recurring_expenses;
create policy "Users can insert own recurring expenses" on public.recurring_expenses for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "Users can update own recurring expenses" on public.recurring_expenses;
create policy "Users can update own recurring expenses" on public.recurring_expenses for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "Users can delete own recurring expenses" on public.recurring_expenses;
create policy "Users can delete own recurring expenses" on public.recurring_expenses for delete to authenticated using (user_id = auth.uid());
grant select, insert, update, delete on public.recurring_expenses to authenticated;

-- 지출 연결 종류에 'recurring' 추가. 기존 값은 모두 그대로 허용된다.
alter table public.expense_records drop constraint if exists expense_records_target_type_check;
alter table public.expense_records add constraint expense_records_target_type_check
  check (target_type in ('schedule', 'todo', 'event', 'activity', 'recurring'));

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 이번 변경: 2026-12-26 오늘의 집중(daily_focus)
-- 적용 대상: 2026-12-25 schema.sql 구조
-- 적용 상태: 미적용
-- 새 테이블만 추가한다. 여러 번 실행해도 안전하다.
-- ---------------------------------------------------------------------

create table if not exists public.daily_focus (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  focus_date date not null,
  task_ids text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, focus_date)
);

drop trigger if exists set_daily_focus_updated_at on public.daily_focus;
create trigger set_daily_focus_updated_at before update on public.daily_focus for each row execute function public.set_updated_at();

alter table public.daily_focus enable row level security;
drop policy if exists "Users can read own daily focus" on public.daily_focus;
create policy "Users can read own daily focus" on public.daily_focus for select to authenticated using (user_id = auth.uid());
drop policy if exists "Users can insert own daily focus" on public.daily_focus;
create policy "Users can insert own daily focus" on public.daily_focus for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "Users can update own daily focus" on public.daily_focus;
create policy "Users can update own daily focus" on public.daily_focus for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "Users can delete own daily focus" on public.daily_focus;
create policy "Users can delete own daily focus" on public.daily_focus for delete to authenticated using (user_id = auth.uid());
grant select, insert, update, delete on public.daily_focus to authenticated;

notify pgrst, 'reload schema';
