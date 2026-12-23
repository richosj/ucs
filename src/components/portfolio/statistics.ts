import type { Project } from "@/lib/project";

export function statistics(projects: Project[]) {
  const years = [...new Set(projects.map((p) => p.y).filter(Boolean))].sort();
  const clients = new Map<string, number>();
  for (const project of projects) {
    const name = project.cl.trim();
    if (!name) continue;
    clients.set(name, (clients.get(name) ?? 0) + 1);
  }
  const returning = [...clients.values()].reduce((sum, n) => sum + (n >= 2 ? n : 0), 0);
  return {
    count: projects.length,
    years: years.length,
    firstYear: years[0],
    latestYear: years.at(-1),
    range: years.length > 1 ? `${years[0]} — ${years.at(-1)}` : years[0] ?? "—",
    clients: clients.size,
    returningPercent: projects.length ? Math.round(100 * returning / projects.length) : 0,
  };
}
