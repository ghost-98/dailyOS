import { defineConfig, devices } from "@playwright/test";

/**
 * 화면 흐름 테스트(E2E).
 * - 로그인 없이 도는 테스트: 로그인 화면, PWA 파일, AI API 보호.
 * - 로그인이 필요한 테스트: E2E_EMAIL·E2E_PASSWORD(테스트 계정)를 줄 때만 돈다. 읽기만 하고 저장 버튼은 누르지 않는다.
 *
 * 브라우저: PW_CHANNEL로 고른다(예: msedge, chrome). 비워 두면 Playwright 기본 Chromium을 쓰며
 * 처음 한 번 `npx playwright install chromium`이 필요하다.
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const channel = process.env.PW_CHANNEL || undefined;

export default defineConfig({
  testDir: "./e2e",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  outputDir: ".playwright/results",
  use: {
    baseURL,
    channel,
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel, viewport: { width: 1280, height: 860 } }, dependencies: ["setup"] },
    { name: "mobile", use: { ...devices["Pixel 7"], channel }, dependencies: ["setup"] },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: "npm run dev", url: baseURL, reuseExistingServer: true, timeout: 120_000 },
});
