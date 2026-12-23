import { notFound } from "next/navigation";
import ProjectForm from "@/components/admin/ProjectForm";
import { type Query, readQuery, suffix } from "@/components/admin/search";
import { requireAdmin } from "@/lib/server/auth";
import { getProject, isReadOnly } from "@/lib/server/projects";

export const metadata = { title: "프로젝트 수정" };

type EditProps = { params: Promise<{ id: string }>; searchParams: Promise<Query> };

export default async function EditProjectPage({ params, searchParams }: EditProps) {
  await requireAdmin();
  const project = await getProject((await params).id);
  if (!project) notFound();
  return (
    <ProjectForm
      key={project.id}
      project={project}
      defaultYear={project.y}
      readOnly={isReadOnly()}
      backHref={"/admin/projects" + suffix(readQuery(await searchParams))}
    />
  );
}
