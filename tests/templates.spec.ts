import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page, baseURL }) => {
  // Exercise the local map controls without requesting external tiles or fonts.
  const origin = new URL(baseURL!).origin;
  await page.route(url => /^https?:$/.test(url.protocol) && url.origin !== origin, route => route.abort());
});

test("지도 미리보기 확대와 복귀 시 검색어 유지, 지도와 관리자 유형 전환", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/ucs/templates");
  const frame = page.locator("iframe");
  const preview = page.frameLocator("iframe");
  const next = page.getByRole("button", { name: "다음 템플릿" });
  await expect(frame).toHaveAttribute("src", "/ucs/template-files/ucsmap/type1.html");
  await expect(preview.locator('body[data-layout="type1"] #map .ol-viewport')).toBeVisible();
  const search = preview.locator("#search-keyword");
  await search.fill("여수");
  await page.getByRole("button", { name: "크게보기" }).click();
  const dialog = page.getByRole("dialog", {name:"템플릿 크게보기"});
  await expect(dialog).toBeVisible();
  await expect(search).toHaveValue("여수");
  await dialog.getByRole("button", { name: "닫기" }).click();
  await expect(dialog).toBeHidden();
  await expect(search).toHaveValue("여수");

  for (const layout of ["type2", "type3"]) {
    await next.click();
    await expect(frame).toHaveAttribute("src", `/ucs/template-files/ucsmap/${layout}.html`);
    await expect(preview.locator(`body[data-layout="${layout}"] #map .ol-viewport`)).toBeVisible();
  }
  for (const layout of ["index", "top"]) {
    await next.click();
    await expect(frame).toHaveAttribute("src", `/ucs/template-files/ucsadmin/${layout}.html`);
    await expect(preview.locator(`body[data-page="${layout}"].ready`)).toBeVisible();
  }
  await page.getByRole("button", { name: "크게보기" }).click();
  await preview.locator("main").press("Escape");
  await expect(dialog).toBeHidden();
});

test("모바일에서 가로 넘침 없이 현재 선택한 템플릿의 ZIP 다운로드", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/ucs/templates");
  for (const file of ["UCSMAP.zip", "UCSADMIN.zip"]) {
    if (file === "UCSADMIN.zip") await page.getByRole("button", { name: "이전 템플릿" }).click();
    const link = page.locator(`a[download="${file}"]`);
    await expect(link).toBeVisible();
    await expect(page.locator("iframe")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const pending = page.waitForEvent("download");
    await link.click();
    const download = await pending;
    expect(download.suggestedFilename()).toBe(file);
    const zip = await readFile(await download.path());
    expect(zip.subarray(0, 4).toString("hex")).toBe("504b0304");
  }
});
