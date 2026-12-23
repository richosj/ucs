import "server-only";
import { connection } from "next/server";
import type { Project } from "@/lib/project";
import { readProjects } from "./postgres";

export function isReadOnly() {
  return true;
}

export async function listProjects(): Promise<Project[]> {
  await connection();
  return readProjects();
}

export async function getProject(id: string): Promise<Project | null> {
  await connection();
  return (await readProjects(id))[0] ?? null;
}

export async function storeProject(_project: Project) {
  throw new Error("읽기 전용입니다.");
}
