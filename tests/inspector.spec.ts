import { createServer } from "node:http";
import { test, expect } from "@playwright/test";

test("KRDS Guide 진입부터 수집·검사·PDF·판정 근거까지", async ({page,request}) => {
  test.setTimeout(110_000);
  const site = createServer((req,res) => {
    res.setHeader("Content-Type","text/html; charset=utf-8");
    res.end('<html lang="ko"><title>'+(req.url === "/" ? "기관 대표" : "기관 소개")+'</title><main><h1>검사 대상</h1><a href="/about">기관 소개</a><input id="missing"><button></button></main></html>');
  });
  await new Promise<void>(resolve=>site.listen(0,"127.0.0.1",resolve));
  try {
    const address = site.address();
    if (!address || typeof address === "string") throw new Error("테스트 페이지 실행 실패");
    const base = "http://127.0.0.1:" + address.port;
    await page.goto("/ucs");
    await page.locator(".f-krds a").click();
    await expect(page).toHaveURL("/ucs/krds");
    const inspector = page.frameLocator('iframe[title="KRDS Inspector"]');
    await expect(inspector.locator("#overview-title")).toHaveText("KRDS Inspector");
    await inspector.locator(".scan-jump").click();
    await inspector.locator("#project").fill("UCS 통합 테스트");
    await inspector.locator("#seed-url").fill(base + "/");
    await inspector.locator("#collect-limit").fill("2");
    await inspector.locator("#collect").click();
    await expect(inspector.locator("#collected-list input")).toHaveCount(2,{timeout:20000});
    await inspector.locator("#collected-list input").last().uncheck();
    const scan = page.waitForResponse(r=>r.url().endsWith("/api/scan"));
    await inspector.locator("#scan").click();
    const result = await (await scan).json();
    expect(result.results).toHaveLength(1);
    expect(result.results[0].error).toBeUndefined();
    await expect(inspector.locator("#report-name")).toHaveText("UCS 통합 테스트");
    await inspector.locator("#report-detailed").check();
    const pdf = page.waitForResponse(r=>r.url().endsWith("/api/report"));
    await inspector.locator("#preview").click();
    expect((await (await pdf).body()).subarray(0,5).toString()).toBe("%PDF-");
    await expect(inspector.locator("#download")).toBeVisible();
    await inspector.locator('#report .forward').click();
    await expect(inspector.locator("#finding-menu")).toContainText("접근 가능한 이름");
    const denied = await request.post("/ucs/krds/inspector/api/report",{data:{id:result.id},headers:{Origin:new URL(page.url()).origin}});
    expect(denied.status()).toBe(404);
    await inspector.locator('[data-step="scan-setup"]').click();
    await inspector.locator('[value="manual"]').check();
    await inspector.locator("#urls").fill(base+"/about");
    await expect(inspector.locator("#collected-list input")).toHaveCount(1);
    await page.getByText("UCS의 KRDS 적용 가이드").click();
    await expect(page.locator(".kr-parts")).toBeVisible();
    await page.getByRole("navigation",{name:"메뉴"}).getByText("About").click();
    await expect(page).toHaveURL("/ucs/about");
  } finally {
    site.close();
  }
});
