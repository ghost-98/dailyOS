import { expect, test } from "@playwright/test";
import { collectConsoleErrors } from "./helpers";

test.describe("로그인 전", () => {
  test("로그인하지 않으면 로그인 화면이 보인다", async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await page.goto("/m/day");
    await expect(page.getByRole("heading", { name: "로그인" })).toBeVisible();
    await expect(page.getByPlaceholder("you/example.com")).toBeVisible();
    await expect(page.getByPlaceholder("6자 이상")).toBeVisible();
    await page.getByRole("button", { name: "회원가입" }).click();
    await expect(page.getByRole("heading", { name: "계정 만들기" })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("앱 설치용 파일이 제공된다", async ({ request }) => {
    const manifest = await request.get("/manifest.webmanifest");
    expect(manifest.ok()).toBeTruthy();
    const body = await manifest.json();
    expect(body.name ?? body.short_name).toBeTruthy();
    expect((await request.get("/sw.js")).ok()).toBeTruthy();
  });

  test("AI API는 로그인 없이 쓸 수 없다", async ({ request }) => {
    const response = await request.post("/api/ai/chat", { data: { messages: [{ role: "user", content: "안녕" }] } });
    // 키가 없으면 503, 있으면 로그인 필요(401). 어떤 경우에도 답을 주면 안 된다.
    expect([401, 503]).toContain(response.status());
  });
});
