# dailyOS

개인의 하루, 장소, 소비, 사진, 건강, 사람 데이터를 한곳에 쌓고 다시 꺼내 쓰기 위한 개인 Life Database OS입니다.

## 핵심 가치

- **입력은 간단하게**: 한 줄 입력("점심 민수랑 김치찌개 12000원")을 활동·지출·할 일·운동·체중으로 나눠 저장합니다.
- **활동이 원본, 시스템은 렌즈**: 같은 활동을 운동·가계부·사람·지도가 각자 기준(카테고리, 금액, 함께한 사람, 장소)으로 읽습니다.
- **하루 복원**: 하루 화면에서 그날의 행동, 계획, 장소, 사람, 사진, 소비, 건강을 한 장으로 봅니다.
- **계획**: 오늘·예정·전체 할 일, 안 함 상태, 프로젝트, 반복, 하위 할 일, 습관.
- **인사이트와 회고**: 시스템별 한 줄 요약, 발견·흐름·많이 한 것, AI 회고 초안과 기록 비서.

## 주요 화면

하단 탭은 **하루 · 계획 · + · 인사이트 · 보관함**입니다.

- `/` 시작점: `/m/day`로 리다이렉트
- `/m/day`: 날짜 기반 하루 타임라인, 한 줄 입력, 오늘 기분, 상세 패널
- `/m/plan`: 오늘·예정·전체 할 일, 프로젝트, 습관
- `/m/record`: 기록 허브(한 줄 입력 + 종류별 입력)와 수정
- `/m/insights`: 한눈에(요약·발견·흐름), 회고, 물어보기(기록 비서)
- `/m/other`: 보관함 렌즈 — 사람, 가계부, 운동, 지도, 사진
- `/m/search`: 키워드·기간 검색 (상단 바)
- `/m/settings`: 계정, 백업·가져오기, 데이터 관리 (상단 바)
- `/m/workout`: 예전 주소. `/m/other?view=workout`으로 이동합니다.

## 개발 명령

```bash
npm run dev
npm run typecheck
npm run test:records
npm run lint
npm run build
npm run start
```

## 환경 변수

`.env.example`을 복사해 `.env.local`을 만들고 Supabase, Naver Maps/Search 키를 입력합니다.

AI 기능(기록 비서, 회고 초안)은 서버 환경 변수 `ANTHROPIC_API_KEY`가 있을 때만 동작합니다. 키는 [Claude Console](https://platform.claude.com)에서 발급하며 브라우저로 노출되지 않습니다. 모델은 기본 `claude-opus-5-6`이고 `ANTHROPIC_MODEL`로 바꿀 수 있습니다. 키가 없으면 통계·패턴·회고 직접 작성은 그대로 쓰고 AI 버튼만 안내 메시지를 보여 줍니다.

## 데이터베이스

- `supabase/schema.sql`: 전체 데이터 구조의 기준. 새 Supabase 프로젝트에서 실행하면 현재 구조가 처음부터 만들어집니다. 구조가 바뀔 때마다 최종 모습으로 고칩니다.
- `supabase/patch.sql`: 운영 중인 DB에 이번 변경분만 반영하는 임시 수정 SQL. 적용 후 비웁니다.

작성·검증 규칙은 `supabase/README.md`를 봅니다.

## 문서

- `docs/architecture.md`: 현재 코드/데이터 구조와 관리 기준
- `docs/product-map.md`: 상품 가치, 정보 구조, UI 원칙
- `docs/maintenance.md`: 모듈 책임, 정리 범위와 유지보수 점검
- `docs/remove-local-models.md`: (일회성) 예전 라즈베리파이 로컬 모델 정리 절차
- `docs/raspberry-pi-deploy.md`: 라즈베리파이 배포 순서
- `AGENTS.md`: Sites(vinext) 배포 규칙 — 탭 이동 우회 플러그인(`deploy/sites/`) 포함
- `docs/dailyos-ui-design.md`: UI 디자인 방향
