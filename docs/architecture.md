# dailyOS Architecture

이 문서는 2026-12-25 기준 dailyOS의 현재 구조와 변경 기준을 정리한다.

## 제품 구조

dailyOS는 모바일 우선의 개인 Life Database OS다. 현재 구현은 다음 흐름으로 읽는 것이 가장 정확하다.

1. **입력 계층**
   - 한 줄 입력(`features/capture`)과 오늘 기분(`features/checkin`)
   - 활동, 할 일, 이벤트, 기록, 건강, 사진, 수입 상세 입력
   - 모바일 경로: `/m/day`, `/m/record`
2. **시스템 계층**
   - 계획: 할 일·프로젝트·반복·하위 할 일·습관 (`features/plan`, `/m/plan`)
   - 운동: 맨몸·러닝·웨이트·기타 세션, 세트, 루틴, PR, 추이 (`features/workout`, 보관함의 운동 렌즈 `/m/other?view=workout`)
   - 렌즈 규칙: 카테고리가 '운동'인 활동은 운동 기록으로도 읽는다(`features/links/recordLinks.ts`의 `buildWorkoutLog`)
3. **조회·해석 계층**
   - 하루 타임라인과 상세 패널, 키워드 검색
   - 인사이트: 통계 계층 → 패턴 → 회고 → 기록 비서 (`features/insights`, `/m/insights`)
   - 모바일 경로: `/m/day`, `/m/insights`, `/m/search`
4. **보조 관리 계층**
   - 보관함 렌즈: 사람, 가계부, 운동, 지도, 사진
   - 설정, 백업, 데이터 삭제
   - 모바일 경로: `/m/other`, `/m/settings`

루트 `/`는 현재 `/m/day`로 리다이렉트한다.

## 현재 정보 구조

### 기록 입력

- 활동: 실제로 한 행동
- 할 일·이벤트: 계획과 약속
- 하루기록: 짧은 텍스트 맥락
- 건강: 몸무게, 취침·기상
- 운동: 맨몸운동(종목·횟수), 러닝(거리·시간), 웨이트(종목·kg·횟수), 기타(무엇을·시간)
- 사진: 날짜, 메타데이터, 연결 대상
- 수입: 날짜 기반 수입 기록

### 조회·해석

- 하루: 날짜 기준 통합 복원
- 검색: 전체 기록의 키워드 검색
- 인사이트: 날짜별 지표(`dailyMetrics.ts`)로 기간 요약, 이전 기간 비교, 요인-상태 경향을 계산
- 회고: 주간·월간·기간 회고를 `reviews`에 저장. AI 초안(`ai_draft`)과 사용자가 다듬은 본문(`content`)을 분리
- 기록 비서: 도구 호출로 기록을 직접 조회해 근거와 함께 답하는 대화
- 사람: 함께한 사람을 축으로 한 조회
- 장소: 방문 장소와 저장 장소를 분리해 관리
- 가계부: 일정·활동·이벤트에서 파생된 수입/지출 흐름

### 보조 관리

- 설정: 계정, 데이터 관리
- 백업: Supabase 테이블을 JSON으로 내보내고 다시 가져오기
- 삭제: 현재 계정의 앱 데이터와 사진 스토리지를 함께 정리

## 데이터 연결 원칙

- 일정·할 일·이벤트는 계획과 약속의 축이다.
- 활동 기록은 실제로 한 행동의 축이다.
- 지출은 독립 입력보다 일정·할 일·이벤트·활동에서 파생되는 흐름을 우선한다.
- 사진과 하루기록은 날짜에 반드시 연결하고, 가능하면 활동이나 계획 중 하나에 느슨하게 연결한다.
- 장소는 일정·할 일·이벤트·활동에서 나온 흐름과, 별도 보관함의 저장 장소를 분리한다.
- 사람 데이터는 현재 문자열 기반 연결이 기본이며, `people` 테이블은 별도 정규화의 출발점이다.
- 검색은 원천 데이터를 복제하지 않고, 현재 테이블을 읽어 조립하는 방식으로 유지한다.

## 코드 구조

- `src/app`: Next.js 라우트 진입점
- `src/app/m`: 모바일 중심 화면 라우트
- `src/components`: 인증, 레이아웃, 공통 UI
- `src/features/calendar`: 일정·할 일·이벤트 입력과 캘린더 계산
- `src/features/records`: 전체 기록 조립, 검색용 인덱스, 파생 데이터 계산
- `src/features/data`: Supabase CRUD 계층
- `src/features/screens`: 화면 단위 조합과 세부 패널
- `src/lib`: Supabase 클라이언트와 인증 헬퍼
- `src/types/domain.ts`: 공유 도메인 타입
- `supabase/schema.sql`: DB 스키마, RLS, Storage 정책의 기준(최종 모습)
- `supabase/patch.sql`: 운영 DB에 변경분만 반영하는 임시 수정 SQL

## 현재 화면 조합 방식

- 라우트 파일은 최대한 얇게 유지하고 feature view만 연결한다.
- 데이터 로딩은 `useRecordsDataState` 같은 공통 훅으로 묶는다.
- 화면 내부에서는 스냅샷 단위로 조립하고, 액션은 `mutations`로 넘긴다.
- 모바일 입력은 시트/드로어 패턴을 우선한다.
- 하루 화면은 날짜별 타임라인과 상세 패널을 분리한다.
- 기타 화면은 사람, 가계부, 지도, 갤러리를 탭으로 묶어 조회 중심 흐름을 만든다.

## 검색 기준

현재 검색은 두 층으로 본다.

1. **키워드 검색**
   - `records/search/recordSearchItems.ts`의 `buildRecordSearchItems`로 기록을 검색 가능한 아이템 목록으로 만든다.
   - 화면 단에서는 문자열 매칭과 날짜 필터만 사용한다.
2. **기록 비서** (`features/insights/AssistantChat.tsx`, 검색 탭과 인사이트 화면에 공통)
   - `/api/ai/chat`은 Supabase 액세스 토큰을 검증한 뒤 Claude API를 호출하는 얇은 프록시다. 사용자 데이터를 저장하지 않는다.
   - 도구(`aiTools.ts`)는 기간 요약, 날짜별 지표, 패턴, 키워드 검색, 유형별 원문 목록이다. 도구는 브라우저에서 이미 불러온 기록으로 실행되므로(`aiClient.ts`의 `runTool`) RLS 밖의 데이터에 접근할 수 없다.
   - 대화 기록은 받은 응답을 수정 없이 덧붙이기만 한다(append-only). 별도 메모리 문서나 임베딩은 만들지 않는다.

## AI 원칙

- 숫자는 코드(통계 계층)가 계산하고, 모델은 해석과 문장만 맡는다.
- 경향은 인과가 아니라 상관이며 표본 수를 함께 보여 준다.
- 모델 호출은 사용자가 버튼이나 질문으로 직접 시작할 때만 일어난다.

## 현재 리팩터링 기준

- 화면 데이터 로딩은 가능한 한 공통 훅으로 묶는다.
- 대형 화면은 조합 컴포넌트, 패널, 폼, 상세 뷰로 계속 쪼갠다.
- 검색 인덱스는 `records/search/recordSearchItems.ts`, 사람 집계는 `records/people/recordPeople.ts`로 책임을 나눈다.
- 스타일은 `life.css`, `calendar.css`에 계속 누적하지 말고 셸/패널 단위로 분리한다.

## 유지보수 기준

- 새 데이터 입력은 먼저 도메인 타입과 Supabase 스키마를 맞춘다.
- 새 조회 화면은 기존 원천 데이터를 재사용하고 중복 테이블을 만들지 않는다.
- 라우트 파일은 얇게 유지하고 실제 로직은 `src/features/*`에 둔다.
- API 파일의 인증 사용자 조회는 `src/lib/authUser.ts`를 쓴다.
- 실사용 저장/삭제 액션은 로딩, 성공, 실패 메시지를 화면에 표시한다.
- 검색 구조를 바꿀 때는 `records/search/recordSearchItems.ts`와 `screens/search/KeywordSearchPanel.tsx`를 함께 본다.
- `SearchView`는 모드 전환만 담당하며 검색 스타일은 `src/app/styles/search.css`에 둔다.

## 실서비스 전 체크리스트

- `npm run typecheck`, `npm run lint`, `npm run build` 통과
- 운영 DB에 `supabase/patch.sql` 적용 후 비우기
- `life-media` 스토리지 버킷과 RLS 정책 확인
- `.env.local`에 Supabase, Naver 키 설정 (AI를 쓰면 `ANTHROPIC_API_KEY`)
- Settings에서 백업 내보내기/가져오기 동작 확인
- 검색 결과의 하루 상세 링크와 기간 필터 확인

