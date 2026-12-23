import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

async function drag(page: Page, x: number, y: number, dx: number, dy: number) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 8 });
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/ucs");
  await expect(page.locator("body.ready .stage")).toBeVisible();
});

test("글리프 정보, 글자 모드, 프로젝트 수와 배경 문구", async ({ page }) => {
  await expect(page.locator(".menu a")).toHaveText(["KRDS", "Project", "Template", "About"]);
  await page.locator(".f-c").hover();
  await expect(page.locator("#insWord")).toHaveText("Creative");
  await page.locator(".f-s").hover();
  await expect(page.locator("#insWord")).toHaveText("Service");
  for (const mode of ["outline", "skeleton", "fill"]) {
    await page.locator(`.f-u button[data-mode="${mode}"]`).click();
    await expect(page.locator(".f-u .glyph")).toHaveAttribute("data-mode", mode);
  }
  const count = (await page.locator(".coord").textContent())!.match(/W\s+(\d+)/)![1];
  for (const text of ["Archive & Lab", "Make it Clear", "Since 2017", `${count} Projects`, "UI/UX Creative Service"]) {
    await page.locator(".abox-1").click();
    await expect(page.locator("#headline")).toHaveText(text);
  }
});

test("점 편집, 선택 영역, 프레임 이동과 초기화", async ({ page }) => {
  const u = page.locator(".f-u");
  const path = u.locator(".fl");
  const original = (await path.getAttribute("d"))!;
  await page.keyboard.press("p");
  await expect(page.locator(".toolbar [data-tool=pen]")).toHaveAttribute("aria-pressed", "true");
  const point = (await u.locator(".anc").first().boundingBox())!;
  await drag(page, point.x + point.width / 2, point.y + point.height / 2, 26, 14);
  await expect(path).not.toHaveAttribute("d", original);
  await u.dblclick();
  await expect(path).toHaveAttribute("d", original);

  await page.keyboard.press("m");
  await drag(page, 125, 60, 600, 360);
  await expect(u).toHaveClass(/\bsel\b/);
  await expect(page.locator(".f-c")).toHaveClass(/\bsel\b/);
  await page.keyboard.press("Escape");
  await expect(page.locator(".frame.sel")).toHaveCount(0);

  await page.keyboard.press("v");
  const box = (await u.boundingBox())!;
  await drag(page, box.x + box.width / 2, box.y + box.height / 2, 72, -18);
  expect((await u.boundingBox())!.x).toBeCloseTo(box.x + 72, 0);
  await page.keyboard.press("r");
  await expect.poll(async () => (await u.boundingBox())!.x).toBeCloseTo(box.x, 0);
});

test("프로젝트 버튼 끌기와 클릭을 구분하고 돌아오면 도구를 복원한다", async ({ page }) => {
  const frame = page.locator(".f-project");
  const box = (await frame.boundingBox())!;
  await drag(page, box.x + box.width / 2, box.y + box.height / 2, -65, 10);
  await expect(page).toHaveURL(/\/ucs$/);
  expect((await frame.boundingBox())!.x).toBeCloseTo(box.x - 65, 0);
  await page.keyboard.press("r");
  await frame.locator("a").click();
  await expect(page).toHaveURL(/\/ucs\/projects$/);
  await expect(page.locator("body")).not.toHaveClass(/tool-move/);
  await page.locator(".topbar .brand").click();
  await expect(page.locator("body.ready.tool-move .stage")).toBeVisible();
});

test("좁은 화면에서 세로로 배치하고 도구를 숨긴다", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.locator(".f-u").hover();
  await expect.poll(async () => {
    const info = (await page.locator(".info").boundingBox())!;
    const inspector = (await page.locator(".inspector").boundingBox())!;
    return inspector.y - info.y - info.height;
  }).toBeGreaterThan(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".toolbar")).toBeHidden();
  const first = (await page.locator(".f-u").boundingBox())!;
  const second = (await page.locator(".f-c").boundingBox())!;
  expect(second.y).toBeGreaterThan(first.y + first.height);
  const menu = (await page.locator(".menu").boundingBox())!;
  const footer = (await page.locator(".foot-pink").boundingBox())!;
  expect(footer.y).toBeGreaterThan(menu.y + menu.height);
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(390);
});

test("유휴 데모는 사용자 입력으로 중단된다", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(page.locator("#ghost.on")).toBeVisible({ timeout: 9000 });
  await page.mouse.move(300, 200);
  await expect(page.locator("#ghost.on")).toHaveCount(0);
});

