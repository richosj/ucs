import { Pencil, Plus } from "lucide-react";
import Link from "next/link";
import Paging from "@/components/admin/Paging";
import { PageSize, ProjectFilters } from "@/components/admin/ProjectFilters";
import { type Query, readQuery, suffix } from "@/components/admin/search";
import { PROJECT_TYPES } from "@/lib/project";
import { requireAdmin } from "@/lib/server/auth";
import { listProjects } from "@/lib/server/projects";

export const metadata = { title: "프로젝트 목록" };

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  const params = await searchParams;
  const query = readQuery(params);
  const projects = await listProjects();
  const years = Array.from(new Set(projects.map(p => p.y))).sort().reverse();
  if (!years.includes(query.year)) query.year = "";
  if (!PROJECT_TYPES.some(type => type === query.type)) query.type = "";
  const keyword = query.q.normalize().toLowerCase();
  const matches = projects.filter(p =>
    (!query.year || p.y === query.year) &&
    (!query.type || p.ty === query.type) &&
    (!keyword || [p.nm, p.sn, p.cl, p.dc].some(v => v.normalize().toLowerCase().includes(keyword)))
  );
  const pages = Math.ceil(matches.length / query.size);
  query.page = Math.min(query.page, pages || 1);
  const offset = (query.page - 1) * query.size;
  const search = suffix(query);

  return (
    <>
      <div className="page-head">
        <h1>프로젝트 목록</h1>
        <Link className="krds-btn primary" href={"/admin/projects/new" + search}><Plus />프로젝트 등록</Link>
      </div>
      {(params.saved === "created" || params.saved === "updated") && (
        <p role="status" className="notice">프로젝트를 {params.saved === "created" ? "등록" : "수정"}했습니다.</p>
      )}
      <ProjectFilters key={search} query={query} years={years} />
      <section className="panel list-panel" id="list" tabIndex={-1} aria-label="프로젝트 목록">
        <div className="panel-head">
          <h2 aria-live="polite">전체 <span className="total">{matches.length}</span>건
            {pages > 0 && <span className="sr-only"> 중 {query.page}페이지</span>}
          </h2>
          <PageSize key={query.size} value={query.size} />
        </div>
        <div className="scroll" tabIndex={0} role="region" aria-label="프로젝트 검색 결과">
          <table>
            <caption className="sr-only">프로젝트 목록</caption>
            <thead>
              <tr>
                {["번호", "프로젝트명", "기관", "유형", "연도", "관리"].map(name => <th key={name} scope="col">{name}</th>)}
              </tr>
            </thead>
            <tbody>
              {matches.slice(offset, offset + query.size).map((project, i) => {
                const href = "/admin/projects/" + encodeURIComponent(project.id) + "/edit" + search;
                return (
                  <tr key={project.id}>
                    <td className="number">{matches.length - offset - i}</td>
                    <td className="name"><Link className="link-cell" href={href}>{project.nm}</Link></td>
                    <td data-label="기관">{project.cl}</td>
                    <td data-label="유형"><span className="badge">{project.ty}</span></td>
                    <td data-label="연도">{project.y}</td>
                    <td className="edit">
                      <Link className="krds-btn tertiary small" href={href} aria-label={project.nm + " 수정"}><Pencil />수정</Link>
                    </td>
                  </tr>
                );
              })}
              {!matches.length && (
                <tr><td className="empty" colSpan={6}>{projects.length ? "검색 결과가 없습니다." : "등록된 프로젝트가 없습니다."}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <Paging query={query} pages={pages} />
      </section>
    </>
  );
}
