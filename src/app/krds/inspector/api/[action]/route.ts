import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import rules from "../../../../../../inspector/rules/krds-rules.json";

export const runtime = "nodejs";
type Context = { params: Promise<{action:string}> };
const url = z.string().trim().max(4096).url().refine(value => /^https?:\/\//i.test(value));
const schema = z.discriminatedUnion("action", [
  z.object({ action:z.literal("discover"), url, limit:z.number().int().min(1).max(50).default(20) }),
  z.object({ action:z.literal("scan"), projectName:z.string().trim().min(1).max(100), urls:z.array(url).min(1).max(50) }),
  z.object({ action:z.literal("report"), id:z.uuid(), mode:z.enum(["combined","per-url"]).default("combined"),
    detailed:z.boolean().default(false), evidence:z.boolean().default(false) }),
]);

function failure(error:string, status:number) {
  return NextResponse.json({error},{status});
}
export async function GET(_:NextRequest, ctx:Context) {
  const {action} = await ctx.params;
  if (action === "health") return new Response("krds-inspector-launch-25");
  if (action === "rules") return NextResponse.json(rules);
  return failure("지원하지 않는 요청입니다.",404);
}

type Reply = {data:unknown} | {error:string;status:number;data?:never};
let active = 0;
// Keep Playwright page.evaluate functions outside the Next.js compiler/minifier.
function execute(job:object, signal:AbortSignal) {
  return new Promise<Reply>((resolve,reject) => {
    signal.throwIfAborted();
    const child = process.getBuiltinModule("node:child_process").fork(join(process.cwd(),"inspector","dist","worker.js"),[],{
      serialization:"advanced",execArgv:[],silent:true,
    });
    child.stderr?.pipe(process.stderr, {end:false});
    const cancel = () => { if (child.connected) child.disconnect(); };
    const timer = setTimeout(() => child.kill(), 45 * 60_000);
    const cleanup = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort",cancel);
    };
    let received = false;
    signal.addEventListener("abort",cancel,{once:true});
    child.once("message", (reply:Reply) => {
      received = true;
      signal.removeEventListener("abort",cancel);
      if (child.connected) child.send("received", error => { if (error) cancel(); });
      resolve(reply);
    });
    child.once("error",error => {
      cleanup();
      reject(error);
    });
    child.once("exit",(code, terminationSignal) => {
      cleanup();
      if (!received) reject(new Error(`Inspector stopped before returning a result (exit ${code}, signal ${terminationSignal})`));
    });
    child.send(job);
  });
}

export async function POST(req:NextRequest,ctx:Context) {
  const {action} = await ctx.params;
  const host = req.headers.get("host");
  const origin = req.headers.get("origin");
  if (!host || !origin || !["http://"+host,"https://"+host].includes(origin) ||
      req.headers.get("sec-fetch-site") === "cross-site") return failure("UCS에서 다시 시도하세요.",403);
  if (!req.headers.get("content-type")?.startsWith("application/json") ||
      Number(req.headers.get("content-length")) > 1048576) return failure("요청 형식을 확인하세요.",400);
  const body = await req.json().catch(()=>null);
  const parsed = schema.safeParse({...body,action});
  if (!parsed.success) return failure("검사 주소, 페이지 수 또는 보고서 옵션을 확인하세요.",400);
  const data = parsed.data;
  const existing = z.uuid().safeParse(req.cookies.get("krds-session")?.value);
  if (!existing.success && action === "report") return failure("이 브라우저의 검사 결과가 없습니다.",404);
  const owner = existing.success ? existing.data : randomUUID();
  const directory = join(process.cwd(),".ucs-local","inspector",owner);
  const local = process.env.NODE_ENV === "development" && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  const job = data.action === "report" ? {action,id:data.id,options:data,directory}
    : data.action === "scan" ? {...data,urls:[...new Set(data.urls)],directory,local}
    : {...data,local};
  if (active >= 3) return failure("검사 서버가 사용 중입니다. 잠시 후 다시 시도하세요.",429);
  active++;
  try {
    const reply = await execute(job,req.signal);
    if ("error" in reply) return failure(reply.error,reply.status);
    const response = action === "report"
      ? new NextResponse(new Uint8Array(reply.data as Buffer),{headers:{"Content-Type":"application/pdf"}})
      : NextResponse.json(reply.data);
    response.headers.set("Cache-Control","private, no-store");
    if (!existing.success) response.cookies.set("krds-session",owner,{
      httpOnly:true,sameSite:"strict",secure:origin.startsWith("https:"),path:"/ucs/krds/inspector/api",
    });
    return response;
  } catch (error) {
    console.error("UCS inspector",action,error);
    const stage = action === "report" ? "PDF 생성" : action === "discover" ? "페이지 수집" : "페이지 검사";
    return failure(`${stage} 중 검사 엔진과의 연결이 끊겼습니다. 다시 시도해 주세요.`,500);
  } finally {
    active--;
  }
}


