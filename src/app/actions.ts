"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { imageUrl, projectUrl, PROJECT_TYPES } from "@/lib/project";
import { requireAdmin, signIn, signOut } from "@/lib/server/auth";
import { attachImages } from "@/lib/server/images";
import { getProject, isReadOnly, storeProject } from "@/lib/server/projects";

type Result = { error: string };

export async function login(_: Result, data: FormData): Promise<Result> {
  const username = String(data.get("username") ?? "").trim();
  const password = String(data.get("password") ?? "");
  if (!await signIn(username, password, data.has("remember"))) {
    return { error: "아이디와 비밀번호 또는 계정 상태를 확인해 주세요." };
  }
  redirect("/admin/projects");
}

export async function logout() {
  await signOut();
  redirect("/admin/login");
}

const text = z.string().trim().max(200, "200자 이내로 입력해 주세요.");
const link = z.string().trim().max(2048).refine(
  value => !value || Boolean(projectUrl(value)), "사이트 또는 보기 주소를 확인해 주세요."
).default("");
const image = z.string().trim().max(2048).refine(
  value => !value || Boolean(imageUrl(value)), "이미지 파일명 또는 주소를 확인해 주세요."
).default("");

const fields = z.object({
  nm: text.min(1, "프로젝트명을 입력해 주세요."),
  cl: text.min(1, "기관을 입력해 주세요."),
  y: z.string().trim().regex(/^\d{4}$/, "연도는 숫자 네 자리로 입력해 주세요."),
  ty: z.enum(PROJECT_TYPES, { error: "프로젝트 유형을 선택해 주세요." }),
  dt: text.default(""), sn: text.default(""),
  dc: z.string().trim().max(10000, "설명은 10,000자 이내로 입력해 주세요.").default(""),
  url: link, vurl: link,
  img: image, bg: image, main: image, sub: image, tp: image, tpm: image,
});

export async function saveProject(_: Result, data: FormData): Promise<Result> {
  await requireAdmin();
  if (isReadOnly()) return { error: "읽기 전용으로 연결되어 있습니다." };
  const parsed = fields.safeParse(Object.fromEntries(data));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const id = String(data.get("id") ?? "");
  if (id && !await getProject(id)) return { error: "수정할 프로젝트를 찾을 수 없습니다." };

  const project = { id: id || randomUUID(), ...parsed.data };
  try {
    if (!await attachImages(data, project)) {
      return { error: "파일당 5MB 이하의 JPG, PNG, WebP, GIF 이미지를 선택해 주세요." };
    }
    await storeProject(project);
  } catch {
    return { error: "프로젝트를 저장할 수 없습니다." };
  }
  revalidatePath("/", "layout");
  redirect("/admin/projects?saved=" + (id ? "updated" : "created"));
}
