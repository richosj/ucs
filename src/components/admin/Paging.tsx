import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";
import { type readQuery, suffix } from "./search";

type PagingProps = { query: ReturnType<typeof readQuery>; pages: number };

export default function Paging({ query, pages }: PagingProps) {
  if (pages < 2) return null;
  const { page } = query;
  const start = Math.max(1, Math.min(pages - 4, page - 2));
  const visible = new Set([1]);
  for (let i = start; i <= Math.min(start + 4, pages); i++) visible.add(i);
  visible.add(pages);
  const href = (page: number) => "/admin/projects" + suffix({ ...query, page }) + "#list";

  return (
    <nav className="paging" aria-label="페이지 이동">
      {page > 1
        ? <Link href={href(page - 1)} aria-label="이전 페이지"><ChevronLeft /></Link>
        : <span aria-hidden="true"><ChevronLeft /></span>}
      {Array.from(visible, n => (
        <Fragment key={n}>
          {n > 1 && !visible.has(n - 1) && <span className="dots" aria-hidden="true">…</span>}
          <Link
            href={href(n)} aria-current={page === n ? "page" : undefined} aria-label={n + " 페이지"}
            className={n !== 1 && n !== pages && Math.abs(page - n) > 1 ? "far" : undefined}
          >
            {n}
          </Link>
        </Fragment>
      ))}
      {page < pages
        ? <Link href={href(page + 1)} aria-label="다음 페이지"><ChevronRight /></Link>
        : <span aria-hidden="true"><ChevronRight /></span>}
    </nav>
  );
}
