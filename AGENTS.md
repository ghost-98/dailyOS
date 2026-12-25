# dailyOS 작업 안내 (Codex 등 에이전트용)

작업 규칙(브랜치, 커밋, 검사)은 [DEVELOPMENT.md](DEVELOPMENT.md)를 따른다.

## Sites 배포 (원격 최신 코드를 배포할 때 반드시)

Sites는 이 저장소를 vinext(Vite)로 옮겨 Cloudflare Worker에 게시한다. 원래 Next.js 빌드와 달라서 아래를 지켜야 한다.

1. **탭 이동 우회 플러그인을 넣는다.** `deploy/sites/keep-vinext-link-imports.ts`를 배포 소스로 복사하고, 배포 소스의 `vite.config.ts`에서 `plugins` 배열 맨 앞(`vinext()` 앞)에 `keepVinextLinkImports()`를 등록한다.
   - 빼면 vinext 1.0.0-beta.5 빌드에서 하단 탭(하루·계획·인사이트·보관함)을 눌러도 화면이 넘어가지 않는다. 콘솔에 `e is not a function`(link 청크)과 `[vinext] RSC prefetch setup error`가 난다.
2. **빌드 후 확인한다.** 게시 전에 로컬 미리보기(또는 게시 직후 실제 주소)에서 로그인한 뒤 하단 탭을 차례로 눌러 화면이 바뀌는지, 콘솔에 위 오류가 없는지 본다.
3. vinext를 새 버전으로 올렸을 때 플러그인 없이도 2번이 통과하면 플러그인과 이 항목을 지운다.

배포 작업 폴더(`.sites-deploy-*/`)는 커밋하지 않는다.
