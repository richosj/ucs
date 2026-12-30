"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { imageUrl, type Project } from "@/lib/project";
import { projectCode, TargetIcon } from "./ProjectBadge";
import { ProjectDialog } from "./ProjectDialog";
import { ProjectHeadline } from "./ProjectHeadline";
import { Reveal } from "./Reveal";
import { statistics } from "./statistics";

const PAGE_SIZE = 20;

const SORT_ORDERS = [
  { value: "newest", label: "최신순" },
  { value: "oldest", label: "오래된순" },
] as const;

type SortOrder = (typeof SORT_ORDERS)[number]["value"];

function sizeThumbnail(img: HTMLImageElement | null) {
  if (img && img.naturalWidth > img.naturalHeight) {
    img.parentElement?.style.setProperty("--cover", `url("${img.src}")`);
    img.classList.add("wide");
  }
}

function cardPosition(index: number, card: HTMLButtonElement) {
  const position = `X ${card.offsetLeft} · Y ${card.offsetTop}`;

  return { index, position };
}

function Inspector({ project, code, position }: { project: Project; code: string; position?: string }) {
  const inspector = useRef<HTMLElement>(null);
  useEffect(() => {
    const card = inspector.current;
    if (!card) return;
    card.classList.remove("flash");
    void card.offsetWidth;
    card.classList.add("flash");
  }, [project.id]);

  return (
    <aside className="pinspect" id="pinspect" ref={inspector} aria-live="polite">
      <div className="main">
        <div className="top">
          <TargetIcon type={project.ty} />
          <svg viewBox="0 0 44 24" aria-hidden="true">
            <path d="M2 8 L42 2 V22 L2 16 Z" fill="none" stroke="#141414" strokeWidth="2" strokeDasharray="4 3" />
          </svg>
          <b id="piType">{project.ty[0]}</b>
        </div>
        <div className="code" id="piCode">{code}</div>
        <div className="name" id="piName">{[project.cl, project.nm].filter(Boolean).join(" · ")}</div>
        <div className="kind" id="piKind">{project.ty}</div>
      </div>
      <div className="side">
        <div>
          <small>YEAR</small>
          <strong id="piYear">{project.y}</strong>
          <small className="pos" id="piXY">{position}</small>
        </div>
      </div>
    </aside>
  );
}

export function ProjectGallery({ projects }: { projects: Project[] }) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [year, setYear] = useState("");
  const [order, setOrder] = useState<SortOrder>("newest");
  const [inspected, setInspected] = useState<ReturnType<typeof cardPosition>>();
  const [opened, setOpened] = useState<number | null>(null);
  const first = useRef<HTMLButtonElement>(null);
  const { count, clients, range, firstYear } = useMemo(() => statistics(projects), [projects]);
  const titles = useMemo(() => {
    if (!count) return ["Project"];
    return [
      "Project",
      count === 1 ? "1 Project" : `${count} Projects`,
      clients === 1 ? "1 Client" : `${clients} Clients`,
      range.replaceAll(" ", ""),
    ];
  }, [count, clients, range]);
  // Codes stay attached to each project when the list is filtered or reordered.
  const codes = useMemo(
    () => new Map(projects.map((project, index) => [project.id, projectCode(projects.length, index)])),
    [projects],
  );
  const codeOf = (project: Project) => codes.get(project.id) ?? "";
  const years = useMemo(
    () => [...new Set(projects.map((project) => project.y).filter(Boolean))].sort().reverse(),
    [projects],
  );
  const list = useMemo(() => {
    // The source list is newest first; reversing also flips the order within a year.
    const sorted = [...projects].sort((a, b) => b.y.localeCompare(a.y));
    if (order === "oldest") sorted.reverse();
    return year ? sorted.filter((project) => project.y === year) : sorted;
  }, [projects, year, order]);
  const shown = Math.min(limit, list.length);
  const next = Math.min(shown + PAGE_SIZE, list.length);
  const active = inspected?.index ?? 0;

  function arrange(nextYear: string, nextOrder: SortOrder) {
    if (nextYear === year && nextOrder === order) return;
    setYear(nextYear);
    setOrder(nextOrder);
    setLimit(PAGE_SIZE);
    setInspected(undefined);
  }

  useEffect(() => {
    if (first.current) setInspected(cardPosition(0, first.current));
  }, [list]);

  return (
    <>
      <section className="hero">
        <div className="dotfield" />
        <ProjectHeadline titles={titles} />
        <p className="lead">
          {firstYear && `${firstYear}년부터 지금까지, `}공공과 기업의 서비스를 사용자 중심으로 다시 설계해 온 기록입니다.<br />
          {projects.length ? "카드를 눌러 프로젝트를 열어보세요." : "등록된 프로젝트가 없습니다."}
        </p>
        {list[active] && (
          <Inspector
            project={list[active]}
            code={codeOf(list[active])}
            position={inspected?.position}
          />
        )}
      </section>
      <div className="project-bar">
        <p className="count-line" id="count" aria-live="polite">
          <b>{list.length}</b>개 중 <b>{shown}</b>개
        </p>
        {projects.length > 0 && (
          <div className="project-sort">
            <select
              aria-label="연도 선택"
              value={year}
              className={year ? "on" : undefined}
              onChange={(e) => arrange(e.target.value, order)}
            >
              <option value="">전체 연도</option>
              {years.map((value) => <option key={value} value={value}>{value}년</option>)}
            </select>
            <div className="sort-order" role="group" aria-label="연도 정렬">
              {SORT_ORDERS.map(({ value, label }) => (
                <button key={value} type="button" aria-pressed={order === value} onClick={() => arrange(year, value)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      <Reveal className="project-grid" id="grid" count={shown} revision={`${year}-${order}`}>
        {list.slice(0, shown).map((project, index) => {
          const src = imageUrl(project.img);
          return (
            <button
              className="card pj reveal"
              key={project.id}
              data-i={index}
              ref={index === 0 ? first : undefined}
              aria-haspopup="dialog"
              onMouseEnter={(e) => setInspected(cardPosition(index, e.currentTarget))}
              onFocus={(e) => setInspected(cardPosition(index, e.currentTarget))}
              onClick={() => setOpened(index)}
            >
              <div className="thumb">
                {src && (
                  <img
                    src={src}
                    alt=""
                    loading="lazy"
                    ref={sizeThumbnail}
                    onLoad={(event) => sizeThumbnail(event.currentTarget)}
                    onError={({ currentTarget: img }) => { img.hidden = true; }}
                  />
                )}
              </div>
              <div className="meta">
                <span>{project.cl}</span>
              </div>
              <h4>{project.nm}</h4>
            </button>
          );
        })}
      </Reveal>
      <div className="more-wrap">
        <button className="more" id="more" hidden={shown >= list.length} onClick={() => setLimit(next)}>
          더 보기 +{next - shown}
        </button>
      </div>
      {opened !== null && list[opened] && (
        <ProjectDialog projects={list} codeOf={codeOf} start={opened} onClose={() => setOpened(null)} />
      )}
    </>
  );
}



