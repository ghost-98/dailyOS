import { expect, test as setup } from "@playwright/test";
import { AUTH_FILE, hasTestAccount } from "./helpers";

/** 테스트 계정으로 한 번 로그인해 세션을 저장한다. 계정 정보가 없으면 로그인 테스트는 모두 건너뛴다. */
setup("테스트 계정 로그인", async ({ page }) => {
  setup.skip(!hasTestAccount(), "E2E_EMAIL·E2E_PASSWORD가 없어 로그인 테스트를 건너뜁니다.");
  await page.goto("/m/day");
  await page.getByPlaceholder("you/example.com").fill(process.env.E2E_EMAIL!);
  await page.getByPlaceholder("6자 이상").fill(process.env.E2E_PASSWORD!);
  await page.locator(".auth-submit").click();
  await expect(page.locator(".auth-page")).toHaveCount(0, { timeout: 20_000 });
  await page.context().storageState({ path: AUTH_FILE });
});
