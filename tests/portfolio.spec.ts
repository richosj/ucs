import { expect, test } from "@playwright/test";

// Keep the local tests independent of the archive image host.
test.beforeEach(async ({ page }) => {
  await page.route("https://ucs.all4land.com/ucs/images/db/**", (route) => route.fulfill({
    contentType: "image/svg+xml",
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="840" height="1080"/>',
  }));
});

test("프로젝트 정보, 상세 이동, 닫기와 연도 구분 없는 더 보기", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/ucs/projects");
  await expect(page.locator("body")).toHaveAttribute("data-sec", "project");

  const cards = page.locator("#grid .pj");
  const first = cards.first();
  const firstName = await first.locator("h4").innerText();
  const secondName = await cards.nth(1).locator("h4").innerText();
  await cards.nth(1).hover();
  await expect(page.locator("#piName")).toContainText(secondName);
  await first.focus();
  await expect(page.locator("#piName")).toContainText(firstName);
  await first.press("Enter");

  const detail = page.getByRole("dialog", { name: "프로젝트 상세" });
  await expect(detail.locator("h2")).toHaveText(firstName);
  await page.keyboard.press("ArrowRight");
  await expect(detail.locator("h2")).toHaveText(secondName);
  await page.keyboard.press("ArrowLeft");
  await expect(detail.locator("h2")).toHaveText(firstName);
  await page.keyboard.press("Escape");
  await expect(detail).toBeHidden();
  await expect(first).toBeFocused();

  const total = Number(await page.locator("#count b").first().innerText());
  const shown = await cards.count();
  const more = page.locator("#more");
  const batch = Number((await more.innerText()).split("+")[1]);
  expect(shown).toBe(Math.min(20, total));
  expect(total).toBeGreaterThan(shown);
  expect(batch).toBeGreaterThan(0);
  await more.click();
  await expect(cards).toHaveCount(shown + batch);
  await expect(page.locator("#count b").last()).toHaveText(String(shown + batch));
  await expect(page.locator(".year-h")).toHaveCount(0);
});

test("모바일에서 홈과 공통 메뉴를 통해 공개 화면 이동", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/ucs");
  const nav = page.getByRole("navigation", { name: "메뉴" });
  const labels = ["KRDS", "Project", "Template", "About"];
  await expect(nav.getByRole("link")).toHaveText(labels);
  await nav.getByRole("link", { name: "Project" }).click();
  await expect(page).toHaveURL("/ucs/projects");
  await expect(nav.getByRole("link")).toHaveText(labels);
  await expect(nav.locator('[aria-current="page"]')).toHaveText("Project");
  await expect(page.locator("#pinspect")).toBeHidden();
  const total = await page.locator("#count b").first().innerText();
  await nav.getByRole("link", { name: "KRDS" }).click();
  await expect(page).toHaveURL("/ucs/krds");
  await expect(nav.getByRole("link")).toHaveText(labels);
  await expect(nav.locator('[aria-current="page"]')).toHaveText("KRDS");
  await nav.getByRole("link", { name: "Template" }).click();
  await expect(page).toHaveURL("/ucs/templates");
  await expect(nav.getByRole("link")).toHaveText(labels);
  await expect(nav.locator('[aria-current="page"]')).toHaveText("Template");
  await nav.getByRole("link", { name: "About" }).click();
  await expect(page).toHaveURL("/ucs/about");
  await expect(nav.getByRole("link")).toHaveText(labels);
  await expect(nav.locator('[aria-current="page"]')).toHaveText("About");
  const count = page.locator(".stat b").first();
  await count.scrollIntoViewIfNeeded();
  await expect(count).toHaveText(total);
  await page.locator(".topbar .brand").click();
  await expect(page).toHaveURL("/ucs");
  await expect(page.locator(".stage")).toBeVisible();
});
