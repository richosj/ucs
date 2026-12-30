import "server-only";
import { createTransport } from "nodemailer";
import { connection } from "next/server";

export type SupportInquiry = { name: string; email: string; message: string };

function mailConfig() {
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS;
  const from = process.env.SUPPORT_MAIL_FROM?.trim() || user;
  if (!user || !pass || !from?.includes("@")) return null;
  return {
    host: process.env.SMTP_HOST?.trim() || "mail.all4land.com",
    port: Number(process.env.SMTP_PORT) || 465,
    auth: { user, pass },
    from,
    to: process.env.SUPPORT_MAIL_TO?.trim() || "okm7327@all4land.com",
  };
}

export async function isSupportMailEnabled() {
  await connection();
  return mailConfig() !== null;
}

export async function sendSupportMail({ name, email, message }: SupportInquiry) {
  const config = mailConfig();
  if (!config) throw new Error("SMTP is not configured");
  const { host, port, auth, from, to } = config;
  const secure = port === 465;
  const transport = createTransport({
    host, port, secure, auth,
    // Credentials must not travel in clear text, except to a relay on this machine.
    requireTLS: !secure && !["127.0.0.1", "localhost"].includes(host),
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  await transport.sendMail({
    from: { name: "UCS", address: from },
    to,
    replyTo: { name, address: email },
    subject: `[UCS] UI/UX 지원 문의 - ${name}`,
    text: `이름: ${name}\n답변받을 이메일: ${email}\n\n${message}`,
  });
}

// A local, single-server limit. The overall cap also covers spoofed client addresses.
type Window = { count: number; resetAt: number };
const runtime = globalThis as typeof globalThis & { ucsMailLimits?: Map<string, Window> };
const limits = runtime.ucsMailLimits ??= new Map<string, Window>();

export function takeSupportMailQuota(client: string) {
  const now = Date.now();
  for (const [key, window] of limits) if (window.resetAt <= now) limits.delete(key);
  const rules = [
    { key: "client:" + client, max: 10, span: 10 * 60_000 },
    { key: "all", max: 50, span: 60 * 60_000 },
  ].map((rule) => ({ ...rule, window: limits.get(rule.key) ?? { count: 0, resetAt: now + rule.span } }));
  if (rules.some(({ window, max }) => window.count >= max)) return false;
  for (const { key, window } of rules) limits.set(key, { ...window, count: window.count + 1 });
  return true;
}
