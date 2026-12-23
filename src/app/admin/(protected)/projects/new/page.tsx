import ProjectForm from "@/components/admin/ProjectForm";
import { type Query, readQuery, suffix } from "@/components/admin/search";
import { requireAdmin } from "@/lib/server/auth";
import { isReadOnly } from "@/lib/server/projects";

export const metadata = { title: "프로젝트 등록" };

export default async function NewProjectPage({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  return (
    <ProjectForm
      defaultYear={String(new Date().getFullYear())}
      readOnly={isReadOnly()}
      backHref={"/admin/projects" + suffix(readQuery(await searchParams))}
    />
  );
}
