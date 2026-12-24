# Supabase DB

SQL 파일은 두 개만 둔다.

| 파일 | 역할 | 언제 실행 |
|---|---|---|
| `schema.sql` | 전체 데이터 구조의 **기준**. 빈 프로젝트에서 실행하면 지금의 dailyOS 구조(테이블, 제약, 인덱스, 함수, 트리거, RLS, 권한, 스토리지)가 처음부터 만들어진다. | 새 Supabase 프로젝트를 만들 때 |
| `patch.sql` | 운영 중인 DB에 **이번에 바뀐 부분만** 반영하는 임시 수정 SQL. | 구조가 바뀐 뒤 운영 DB에 한 번 |

실행은 Supabase Dashboard > SQL Editor에 파일 전체를 붙여 넣고 Run.

## 구조를 바꿀 때의 규칙

1. `schema.sql`을 바뀐 **최종 모습**으로 고친다. 컬럼은 `create table` 안에 넣고, `alter table ... add column` 같은 덧붙이기는 쓰지 않는다.
2. `patch.sql`에 기존 DB를 그 모습으로 바꾸는 SQL을 쓴다. 맨 위 머리말에 날짜, 내용, 적용 대상을 적는다.
3. 두 경로가 같은 구조가 되는지 확인한다: 빈 DB + `schema.sql` == 직전 구조 + 샘플 데이터 + `patch.sql`. 둘 다 두 번 실행해도 오류가 없어야 한다.
4. 운영 DB에 `patch.sql`을 적용했으면 내용을 비우고 파일 끝의 "다음 변경 틀"만 남긴다. 변경 이력은 git에 남는다.

`patch.sql` 작성 원칙

- 기존 행을 지우거나 덮어쓰지 않는다. 테이블·컬럼 삭제가 꼭 필요하면 데이터 백업 후 따로 결정한다.
- 다시 실행해도 결과가 같게 쓴다: `create table if not exists`, `add column if not exists`, `drop policy if exists` 후 `create policy`.
- 제약을 바꿀 때는 기존 값을 모두 포함하도록 넓힌다(예: `workout_sessions.type`).

## 현재 상태 (2026-12-24)

- `patch.sql`: 비어 있음. Life OS 확장(체크인, 운동 세트·루틴, 프로젝트·반복 할 일, 습관, 회고)은 2026-12-24 운영 DB에 적용했다.
- 예전 기록 대화용 `memory_*` 테이블과 `vector` 확장은 `schema.sql`에 없다. 운영 DB에 남아 있는 것은 지우지 않았으므로 데이터도 그대로다. 정리하려면 백업 후 별도로 결정한다.
- 예전 `migrations/` 폴더는 `schema.sql`에 합치고 삭제했다. 과거 파일은 git 기록에서 볼 수 있다.

## 구성

| 구역 | 테이블 |
|---|---|
| 계정 | `profiles` |
| 계획 | `projects`, `tasks`, `calendar_events` |
| 하루 기록 | `life_activities`, `activity_categories`, `daily_logs`, `life_photos`, `daily_checkins` |
| 건강·운동 | `weight_records`, `workout_sessions`, `workout_sets`, `workout_templates`, `exercises` |
| 습관 | `habits`, `habit_logs` |
| 돈 | `expense_records`, `income_records` |
| 사람·장소 | `people`, `saved_places`, `place_verifications` |
| 회고 | `reviews` |
