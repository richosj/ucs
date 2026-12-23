import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { IMAGE_FIELDS, type Project } from "@/lib/project";

export const uploadRoot = join(process.cwd(), ".ucs-local", "uploads");
export const mediaTypes: Record<string, string> = {
  jpg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp",
};

export async function attachImages(data: FormData, project: Project): Promise<boolean> {
  const files: { name: string; bytes: Buffer }[] = [];
  for (const field of IMAGE_FIELDS) {
    const file = data.get(field + "File");
    // An untouched file input can arrive as an empty octet-stream on Node.
    if (!file || (typeof file !== "string" && !file.size && file.type === "application/octet-stream")) continue;
    if (typeof file === "string" || !file.size || file.size > 5 * 1024 * 1024) return false;
    const bytes = Buffer.from(await file.arrayBuffer());
    const metadata = await sharp(bytes).metadata().catch(() => null);
    if (!metadata) return false;
    const ext = metadata.format === "jpeg" ? "jpg" : metadata.format;
    if (!(ext in mediaTypes) || mediaTypes[ext] !== file.type) return false;
    const name = randomUUID() + "." + ext;
    project[field] = "/ucs/uploads/" + name;
    files.push({ name, bytes });
  }
  if (files.length) {
    await mkdir(uploadRoot, { recursive: true });
    for (const { name, bytes } of files) await writeFile(join(uploadRoot, name), bytes, { flag: "wx" });
  }
  return true;
}
