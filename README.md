# dailyOS

개인의 하루, 장소, 소비, 사진, 건강, 사람 데이터를 한곳에 쌓고 다시 꺼내 쓰기 위한 개인 Life Database OS입니다.

## 핵심 가치

- **기록 입력**: 활동, 할 일·이벤트, 하루기록, 사진, 건강, 수입을 날짜와 맥락에 연결합니다.
- **하루 복원**: 하루 화면에서 그날의 행동, 계획, 장소, 사람, 사진, 소비, 건강을 한 장으로 봅니다.
- **빠른 입력**: 하루 화면의 한 줄 입력("점심 민수랑 김치찌개 12000원")과 저녁 체크인으로 기록 부담을 줄입니다.
- **계획과 운동 시스템**: 프로젝트·반복·하위 할 일·습관, 세트·루틴·PR·추이를 갖춘 운동 기록을 독립 화면으로 운영합니다.
- **인사이트와 회고**: 수면·기분·지출·운동 통계와 패턴, AI 회고 초안, 기록 근거로 답하는 기록 비서를 제공합니다.
- **회고와 검색**: 키워드와 기간으로 쌓인 기록을 다시 찾습니다.
- **개인 운영**: 가계부, 장소 보관함, 사람 관리를 라이프 DB와 느슨하게 연결합니다.

## 주요 화면

- `/` 시작점: `/m/day`로 리다이렉트
- `/m/day`: 날짜 기반 하루 타임라인, 한 줄 입력, 하루 체크인, 상세 패널
- `/m/plan`: 오늘·예정 할 일, 프로젝트, 반복, 습관
- `/m/workout`: 운동 세션(세트·RPE·심박), 루틴, PR, 추이 차트
- `/m/insights`: 기간 통계, 패턴, 주간·월간 회고(AI 초안), 기록 비서
- `/m/record`: 활동, 할 일·이벤트, 기록, 건강, 사진, 수입 입력과 수정
- `/m/search`: 키워드 검색과 기록 비서
- `/m/other`: 사람, 가계부, 지도, 사진 묶음 조회
- `/m/settings`: 계정, 알림, 백업, 데이터 관리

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
- `docs/remove-local-models.md`: 라즈베리파이의 로컬 모델 및 메모리 DB 정리 절차
- `docs/raspberry-pi-deploy.md`: 라즈베리파이 배포 순서
- `docs/dailyos-ui-design.md`: UI 디자인 방향
