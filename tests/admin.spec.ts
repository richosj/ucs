import { expect, test } from "@playwright/test";

test.use({ reducedMotion: "reduce" });

test("관리 화면은 로그인 전 접근을 막고 잘못된 비밀번호를 거절한다", async ({ page }) => {
  for (const path of ["", "/projects", "/projects/new", "/projects/unknown/edit"]) {
    await page.goto("/ucs/admin" + path);
    await expect(page).toHaveURL("/ucs/admin/login");
  }
  await expect(page.getByRole("button", { name: "자동 입력" })).toHaveCount(0);
  await page.locator("#username").fill("admin");
  await page.locator("#password").fill("wrong");
  await page.getByLabel("비밀번호 표시").click();
  await expect(page.locator("#password")).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  await expect(page.locator("#login-error")).toBeVisible();
  await expect(page).toHaveURL("/ucs/admin/login");
});
