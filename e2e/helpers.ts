import type { Page } from "@playwright/test";

export const AUTH_FILE = ".playwright/auth.json";

export function hasTestAccount() {
  return Boolean(process.env.E2E_EMAIL && process.env.E2E_PASSWORD);
}

/** 콘솔 오류를 모아 둔다. 테스트 끝에 비어 있는지 확인한다(네트워크 경고는 뺀다). */
export function collectConsoleErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (/Failed to load resource|favicon|net::ERR/i.test(text)) return;
    errors.push(text);
  });
  return errors;
}
