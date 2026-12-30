import { createServer } from "node:net";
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
  // Card details are visible before any hover.
  await expect(first.locator("h4")).toHaveCSS("opacity", "1");
  await expect(first).toHaveCSS("border-top-color", "rgb(20, 20, 20)");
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

test("프로젝트 목록을 연도별로 정렬하고 고르기", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/ucs/projects");
  const cards = page.locator("#grid .pj");
  const total = page.locator("#count b").first();
  const yearSelect = page.getByLabel("연도 선택");
  const oldest = page.getByRole("button", { name: "오래된순" });
  const years = (await yearSelect.locator("option").allTextContents()).slice(1).map((text) => text.replace("년", ""));
  const all = await total.innerText();
  const firstName = await cards.first().locator("h4").innerText();
  await expect(page.locator("#piYear")).toHaveText(years[0]);
  await expect(page.locator("#piXY")).toContainText("X");

  await page.locator("#more").click();
  await oldest.click();
  await expect(oldest).toHaveAttribute("aria-pressed", "true");
  await expect(cards).toHaveCount(20);
  await expect(cards.first()).toHaveClass(/\bin\b/);
  await expect(page.locator("#piYear")).toHaveText(years.at(-1)!);
  await expect(page.locator("#piCode")).toHaveText("P-001");
  const secondName = await cards.nth(1).locator("h4").innerText();
  await cards.first().click();
  const detail = page.getByRole("dialog", { name: "프로젝트 상세" });
  await expect(detail.locator(".code")).toHaveText("P-001");
  await page.keyboard.press("ArrowRight");
  await expect(detail.locator("h2")).toHaveText(secondName);
  await expect(detail.locator(".code")).toHaveText("P-002");
  await page.keyboard.press("Escape");

  await yearSelect.selectOption(years[1]);
  await expect(page.locator("#piYear")).toHaveText(years[1]);
  await expect(cards.first()).toHaveClass(/\bin\b/);
  expect(Number(await total.innerText())).toBeLessThan(Number(all));
  await cards.last().focus();
  await expect(page.locator("#piYear")).toHaveText(years[1]);

  await yearSelect.selectOption("");
  await page.getByRole("button", { name: "최신순" }).click();
  await expect(total).toHaveText(all);
  await expect(cards.first().locator("h4")).toHaveText(firstName);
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

// Minimal SMTP server on the port configured in playwright.config.ts.
async function fakeSmtp() {
  const received: string[] = [];
  const server = createServer((socket) => {
    let buffer = "", inData = false, session = "";
    socket.on("error", () => {});
    socket.write("220 test ESMTP\r\n");
    socket.on("data", (chunk) => {
      buffer += chunk;
      for (let end; (end = buffer.indexOf("\r\n")) >= 0;) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (inData) {
          if (line !== ".") { session += line + "\n"; continue; }
          inData = false;
          received.push(session);
          socket.write("250 queued\r\n");
        } else if (line.startsWith("EHLO")) socket.write("250-test\r\n250 AUTH PLAIN\r\n");
        else if (line.startsWith("AUTH")) socket.write("235 ok\r\n");
        else if (line === "DATA") { inData = true; socket.write("354 go\r\n"); }
        else if (line === "QUIT") socket.end("221 bye\r\n");
        else { session += line + "\n"; socket.write("250 ok\r\n"); }
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(3182, "127.0.0.1", resolve));
  return { received, close: () => new Promise((resolve) => server.close(resolve)) };
}

test("About 문의 팝업에서 메일을 보내고 실패하면 내용을 복사", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/ucs/about");
  await page.getByRole("button", { name: "Support 요청" }).click();
  const inquiry = page.getByRole("dialog", { name: "UI/UX 지원 문의" });
  const send = inquiry.getByRole("button", { name: "문의 보내기" });
  const status = inquiry.getByRole("status");
  await inquiry.getByLabel("이름").fill("테스트");
  const email = inquiry.getByLabel("답변받을 이메일");
  const message = inquiry.getByLabel("문의 내용");
  await email.fill("invalid");
  await message.fill("디자인 지원 요청");
  await send.click();
  await expect(email).toBeFocused();
  await email.fill("test@example.com");

  // The mail server is still down.
  await send.click();
  await expect(status).toContainText("메일을 보내지 못했습니다.");
  await expect(message).toHaveValue("디자인 지원 요청");
  await inquiry.getByRole("button", { name: "문의 내용 복사" }).click();
  await expect(status).toHaveText("문의 내용을 복사했습니다.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("디자인 지원 요청");

  const smtp = await fakeSmtp();
  try {
    await send.click();
    await expect(status).toContainText("문의를 보냈습니다");
    await expect(status).toContainText("test@example.com");
    expect(smtp.received).toHaveLength(1);
    expect(smtp.received[0]).toContain("RCPT TO:<team@example.com>");
    expect(smtp.received[0]).toMatch(/Reply-To:.*<test@example\.com>/);
  } finally {
    await smtp.close();
  }
  // The dialog closes by itself and reopens with an empty form.
  await expect(inquiry).toBeHidden({ timeout: 8000 });
  await page.getByRole("button", { name: "Support 요청" }).click();
  await expect(message).toHaveValue("");
  await inquiry.getByRole("button", { name: "닫기" }).click();
  await expect(inquiry).toBeHidden();
  await expect(page).toHaveURL("/ucs/about");
});

test("문의 메일 API는 다른 출처와 잘못된 입력을 거부", async ({ request, baseURL }) => {
  const post = (data: object, origin = baseURL!) =>
    request.post("/ucs/api/support", { data, headers: { origin } });
  const valid = { name: "테스트", email: "test@example.com", message: "문의" };
  expect((await post(valid, "https://example.com")).status()).toBe(403);
  expect((await post({ ...valid, email: "a@example.com,b@example.com" })).status()).toBe(400);
  expect((await post({ ...valid, name: "a\r\nBcc: b@example.com" })).status()).toBe(400);
  expect((await post({ ...valid, message: " " })).status()).toBe(400);
  // A filled trap field is accepted without delivery.
  expect((await post({ ...valid, website: "spam" })).status()).toBe(200);
});
