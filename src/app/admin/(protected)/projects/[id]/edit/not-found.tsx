import Link from "next/link";

export default function ProjectNotFound() {
  return (
    <section className="panel">
      <h1>프로젝트를 찾을 수 없습니다.</h1>
      <Link className="link-cell" href="/admin/projects">목록으로</Link>
    </section>
  );
}
