import { expect, test } from "@playwright/test";

for (const path of ["/ucs/a", "/ucs/missing/example"]) {
  test(`${path}에서 UCS 404 화면과 이동 링크를 표시한다`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);

    const main = page.getByRole("main");
    await expect(main.getByRole("img", { name: "404" })).toBeVisible();
    await expect(main.getByRole("heading", { level: 1 })).toHaveText("페이지를 찾을 수 없습니다");

    const home = main.getByRole("link", { name: "UCS 홈으로" });
    const projects = main.getByRole("link", { name: "프로젝트 보기" });
    await expect(home).toHaveAttribute("href", "/ucs");
    await expect(projects).toHaveAttribute("href", "/ucs/projects");

    await page.setViewportSize({ width: 320, height: 640 });
    await expect(home).toBeVisible();
    await expect(projects).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
}
