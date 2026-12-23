import { ProjectGallery } from "@/components/portfolio/ProjectGallery";
import { listProjects } from "@/lib/server/projects";

export const metadata = { title: "Project — UCS Creative Service" };
export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const projects = await listProjects();
  return <ProjectGallery projects={projects} />;
}
