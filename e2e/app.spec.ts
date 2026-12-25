import { expect, test, type Page } from "@playwright/test";
import { AUTH_FILE, collectConsoleErrors, hasTestAccount } from "./helpers";

/**
 * 로그인한 뒤 주요 화면이 열리는지 본다. 테스트 계정의 데이터를 바꾸지 않도록
 * 입력 화면은 열어 보기만 하고 저장·삭제 버튼은 누르지 않는다.
 */
test.skip(!hasTestAccount(), "E2E_EMAIL·E2E_PASSWORD가 없어 건너뜁니다.");
test.use({ storageState: AUTH_FILE });

async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator(".auth-page")).toHaveCount(0);
  // 첫 불러오기가 끝날 때까지 기다린다(스켈레톤이 사라짐).
  await expect(page.locator(".os-skeleton-list")).toHaveCount(0, { timeout: 30_000 });
}

test("하루 화면", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await open(page, "/m/day");
  await expect(page.locator("main")).toBeVisible();
  expect(errors).toEqual([]);
});

test("계획: 탭 전환과 오늘의 집중", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await open(page, "/m/plan");
  await expect(page.getByRole("tab", { name: "오늘" })).toHaveAttribute("aria-selected", "true");
  for (const name of ["예정", "전체", "프로젝트", "습관"]) {
    await page.getByRole("tab", { name }).click();
    await expect(page.getByRole("tab", { name })).toHaveAttribute("aria-selected", "true");
  }
  await expect(page.getByText("새 습관")).toBeVisible();
  expect(errors).toEqual([]);
});

test("가계부: 반복 지출 카드와 입력 폼", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await open(page, "/m/other?view=ledger");
  const card = page.getByRole("region", { name: "반복 지출" });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "추가" }).click();
  await expect(card.getByPlaceholder("예: 월세, 넷플릭스, 휴대폰 요금")).toBeVisible();
  await card.getByRole("button", { name: "취소" }).click();
  expect(errors).toEqual([]);
});

test("운동: 새 기록에서 종목을 추가하면 지난 기록 안내가 보인다", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await open(page, "/m/other?view=workout");
  await page.getByRole("button", { name: /운동 기록하기/ }).click();
  await page.getByRole("radio", { name: "웨이트" }).click();
  const input = page.getByLabel("종목 추가");
  await input.fill("e2e 스쿼트");
  await input.press("Enter");
  await expect(page.getByText(/처음 하는 종목이에요|지난번/)).toBeVisible();
  await page.getByRole("button", { name: "뒤로" }).click();
  expect(errors).toEqual([]);
});

test("인사이트: 지난주 리포트", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await open(page, "/m/insights");
  await expect(page.getByText(/지난주 리포트/)).toBeVisible({ timeout: 30_000 });
  expect(errors).toEqual([]);
});
