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
  await expect(page.locator("#stats")).toHaveCount(0);
  await expect(page.locator(".section-title h3")).toHaveText(["What we do", "Contact"]);
  const support = page.getByRole("button", { name: "Support 요청" });
  await support.click();
  const inquiry = page.getByRole("dialog", { name: "UI/UX 지원 문의" });
  await expect(inquiry).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(inquiry).toBeHidden();
  await expect(support).toBeFocused();
  await page.locator(".topbar .brand").click();
  await expect(page).toHaveURL("/ucs");
  await expect(page.locator(".stage")).toBeVisible();
});

test("About 문의 팝업에서 이메일을 검증하고 문의 내용을 복사", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/ucs/about");
  await page.getByRole("button", { name: "Support 요청" }).click();
  const inquiry = page.getByRole("dialog", { name: "UI/UX 지원 문의" });
  const copy = inquiry.getByRole("button", { name: "문의 내용 복사" });
  await inquiry.getByLabel("이름").fill("테스트");
  const email = inquiry.getByLabel("답변받을 이메일");
  await email.fill("invalid");
  await inquiry.getByLabel("문의 내용").fill("디자인 지원 요청");
  await copy.click();
  await expect(email).toBeFocused();
  await email.fill("test@example.com");
  await copy.click();
  await expect(inquiry.getByRole("status")).toHaveText("문의 내용을 복사했습니다.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("디자인 지원 요청");
  await inquiry.getByRole("button", { name: "닫기" }).click();
  await expect(inquiry).toBeHidden();
  await expect(page).toHaveURL("/ucs/about");
});
