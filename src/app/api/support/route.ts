import { z } from "zod";
import { isSupportMailEnabled, sendSupportMail, takeSupportMailQuota } from "@/lib/server/mail";

export const runtime = "nodejs";

const schema = z.object({
  name: z.string().trim().min(1).max(50).regex(/^[^\p{Cc}]+$/u),
  // One plain address only: no lists, display names or header breaks.
  email: z.string().trim().max(254).regex(/^[^\s@<>()[\]\\,;:"\p{Cc}]+@[^\s@<>()[\]\\,;:"\p{Cc}]+\.[^\s@<>()[\]\\,;:"\p{Cc}.]+$/u),
  message: z.string().trim().min(1).max(5000),
  website: z.string().max(500).optional(),
});

function failure(error: string, status: number) {
  return Response.json({ error }, { status });
}

export async function POST(req: Request) {
  const host = req.headers.get("host");
  const origin = req.headers.get("origin");
  if (!host || !origin || !["http://" + host, "https://" + host].includes(origin) ||
      req.headers.get("sec-fetch-site") === "cross-site") return failure("UCS에서 다시 시도해 주세요.", 403);
  if (!await isSupportMailEnabled()) return failure("지금은 메일을 보낼 수 없습니다.", 503);

  const invalid = "이름, 이메일, 문의 내용을 확인해 주세요.";
  if (!req.headers.get("content-type")?.startsWith("application/json") ||
      Number(req.headers.get("content-length")) > 32768) return failure(invalid, 400);
  const raw = await req.text().catch(() => "");
  if (raw.length > 32768) return failure(invalid, 400);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return failure(invalid, 400); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return failure(invalid, 400);

  const { website, ...inquiry } = parsed.data;
  // Only bots fill the hidden field.
  if (website) return Response.json({ ok: true });

  const client = req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() || "unknown";
  if (!takeSupportMailQuota(client)) return failure("문의가 너무 많습니다. 잠시 후 다시 시도해 주세요.", 429);

  try {
    await sendSupportMail(inquiry);
    return Response.json({ ok: true });
  } catch (error) {
    const { code, responseCode } = error as { code?: string; responseCode?: number };
    console.error("UCS support mail failed", code ?? "unknown", responseCode ?? "");
    return failure("메일을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.", 502);
  }
}
