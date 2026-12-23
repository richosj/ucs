import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { uploadFilePattern } from "@/lib/project";
import { mediaTypes, uploadRoot } from "@/lib/server/images";
import { isReadOnly } from "@/lib/server/projects";

export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (isReadOnly() || !uploadFilePattern.test(name)) return new Response(null, { status: 404 });
  const bytes = await readFile(join(uploadRoot, name)).catch(() => null);
  if (!bytes) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": mediaTypes[name.slice(name.lastIndexOf(".") + 1)],
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
