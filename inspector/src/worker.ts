import { readFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { scanUrls } from "./scanner.js";
import { discoverPages } from "./discovery.js";
import { createPdf } from "./report.js";
import { startPublicProxy, verifyPublicUrl } from "./browser-network.js";
import type { ReportOptions, ScanReport } from "./types.js";

type Job =
  | {action:"discover"; url:string; limit:number; local:boolean}
  | {action:"scan"; urls:string[]; projectName:string; directory:string; local:boolean}
  | {action:"report"; id:string; directory:string; options:ReportOptions};

const controller = new AbortController();
process.on("disconnect", () => controller.abort());
async function run(job: Job) {
  if (job.action === "report") {
    const file = join(job.directory, job.id + ".json");
    const report: ScanReport = JSON.parse(await readFile(file, "utf8"));
    return createPdf(report, job.options);
  }
  if (!job.local) {
    try {
      const urls = job.action === "discover" ? [job.url] : job.urls;
      await Promise.all(urls.map(verifyPublicUrl));
    } catch {
      throw new Error("PUBLIC_ONLY");
    }
  }
  const proxy = job.local ? null : await startPublicProxy();
  const access = proxy ? { url:proxy.url, signal:controller.signal } : undefined;
  try {
    if (job.action === "discover") return await discoverPages(job.url,job.limit,access);
    const report = await scanUrls(job.urls,job.projectName,access);
    await mkdir(job.directory,{recursive:true});
    await writeFile(join(job.directory,report.id + ".json"),JSON.stringify(report,null,2),"utf8");
    return report;
  } finally {
    proxy?.close();
  }
}

process.once("message", async (job: Job) => {
  try {
    const data = await run(job);
    if (process.connected) process.send!({data});
  } catch (error) {
    const missing = job.action === "report" && (error as NodeJS.ErrnoException).code === "ENOENT";
    const restricted = error instanceof Error && error.message === "PUBLIC_ONLY";
    if (!missing && !restricted) console.error("KRDS",job.action,error);
    const message = missing ? "이 브라우저의 검사 결과를 찾지 못했습니다. 다시 검사해 주세요."
      : restricted ? "공개 웹사이트의 기본 HTTP 또는 HTTPS 주소를 입력하세요."
      : job.action === "report" ? "PDF를 만들지 못했습니다."
      : job.action === "discover" ? "페이지를 수집하지 못했습니다. 시작 주소를 확인하세요."
      : "검사를 실행하지 못했습니다. 서버의 Chromium 설치와 실행 로그를 확인하세요.";
    if (process.connected) process.send!({error:message,status:missing ? 404 : 422});
  } finally {
    if (process.connected) process.disconnect();
  }
});
