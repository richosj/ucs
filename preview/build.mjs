import { fileURLToPath } from "node:url";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, copyFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, relative, sep } from "node:path";

mkdirSync(".pages-build", { recursive: true });
const dir = mkdtempSync(".pages-build/site-");
const write = (file, text) => writeFileSync(join(dir, file), text);
const read = file => readFileSync(join(dir, file), "utf8");

// Only public routes are included. Keep the live server and credentials outside the export.
for (const path of [
  "package.json", "tsconfig.json", "public", "css", "src/app/(site)",
  "src/app/layout.tsx", "src/app/not-found.tsx", "src/app/not-found.module.css",
  "src/components/home", "src/components/portfolio", "src/lib/project.ts", "src/lib/navigation.ts",
  "preview/projects.json"
]) cpSync(path, join(dir, path), { recursive: true });

mkdirSync(join(dir, "src/lib/server"));
write("src/lib/server/projects.ts", `
import projects from "../../../preview/projects.json";
import type { Project } from "../project";
export async function listProjects(): Promise<Project[]> { return projects; }
`);
// Static hosting has no mail server, so the inquiry dialog only copies its text.
write("src/lib/server/mail.ts", "export async function isSupportMailEnabled() { return false; }");
write("next.config.mjs", 'export default { basePath: "/ucs", output: "export", trailingSlash: true };');
for (const file of readdirSync(join(dir, "src/app"), { recursive: true })) {
  if (file.endsWith("page.tsx")) {
    const page = join("src/app", file);
    write(page, read(page).replace('export const dynamic = "force-dynamic";', ""));
  }
}
const inspector = "public/krds/inspector/app.js";
write(inspector, read(inspector).replace(/async function verifyEngine\(\) \{[\s\S]*?\n\}/,
  'async function verifyEngine() { throw new Error("화면 미리보기 버전입니다. 실제 검사는 UCS 서버에서 지원합니다."); }'));

execFileSync(process.execPath, [fileURLToPath(import.meta.resolve("next/dist/bin/next")), "build", "--webpack"], { cwd: dir, stdio: "inherit" });
const out = join(dir, "out");
// Next's client requests flattened names for nested route segments on Pages.
for (const file of readdirSync(out, { recursive: true })) {
  const [prefix, suffix] = file.split("__next.");
  if (suffix?.includes(sep) && suffix.endsWith(".txt")) {
    copyFileSync(join(out, file), join(out, prefix + "__next." + suffix.replaceAll(sep, ".")));
  }
}
write("out/.nojekyll", "");
if (process.env.GITHUB_OUTPUT) {
  writeFileSync(process.env.GITHUB_OUTPUT, "path=" + relative(process.cwd(), out) + "\n", { flag: "a" });
}
console.log("Pages:", out);

