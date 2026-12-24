-- =====================================================================
-- dailyOS 임시 수정 SQL (운영 DB 갱신용)
--
-- 역할: 이미 쓰고 있는 DB에 "이번에 바뀐 부분"만 반영한다.
-- 규칙: 1) 구조를 바꿀 때 schema.sql(최종 모습)과 이 파일(변경분)을 함께 고친다.
--       2) 운영 DB에 적용했으면 이 파일을 비워 아래 "다음 변경" 틀만 남긴다.
--       3) 기존 데이터를 지우거나 덮어쓰지 않는다. 여러 번 실행해도 결과가 같게 쓴다.
--
-- 이번 변경: 2026-12-24 할 일 '안 함' 상태 추가
--   - tasks.status 에 'skipped'(하지 않기로 한 일)를 허용한다. 기존 행은 그대로 둔다.
-- 적용 대상: 직전 schema.sql 구조
-- 적용 상태: 미적용
-- =====================================================================

alter table public.tasks drop constraint if exists tasks_status_check;
alter table public.tasks
  add constraint tasks_status_check check (status in ('todo', 'inProgress', 'done', 'skipped'));

notify pgrst, 'reload schema';

-- =====================================================================

-- 다음 변경 틀
--
-- -- 이번 변경: YYYY-MM-DD 무엇을 바꾸는지
-- -- 적용 대상: 직전 schema.sql 구조
-- -- 적용 상태: 미적용
-- -- (변경 SQL: add column if not exists / create table if not exists 등 다시 실행해도 안전하게)
-- -- notify pgrst, 'reload schema';
