"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { imageUrl, type Project } from "@/lib/project";
import { projectCode, TargetIcon } from "./ProjectBadge";
import { ProjectDialog } from "./ProjectDialog";
import { ProjectHeadline } from "./ProjectHeadline";
import { Reveal } from "./Reveal";
import { statistics } from "./statistics";

const PAGE_SIZE = 20;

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
  const [shown, setShown] = useState(() => Math.min(PAGE_SIZE, projects.length));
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
  const next = Math.min(shown + PAGE_SIZE, projects.length);
  const active = inspected?.index ?? 0;

  useEffect(() => {
    if (first.current) setInspected(cardPosition(0, first.current));
  }, [projects]);

  return (
    <>
      <section className="hero">
        <div className="dotfield" />
        <ProjectHeadline titles={titles} />
        <p className="lead">
          {firstYear && `${firstYear}년부터 지금까지, `}공공과 기업의 서비스를 사용자 중심으로 다시 설계해 온 기록입니다.<br />
          {projects.length ? "카드를 눌러 프로젝트를 열어보세요." : "등록된 프로젝트가 없습니다."}
        </p>
        {projects[active] && (
          <Inspector
            project={projects[active]}
            code={projectCode(projects.length, active)}
            position={inspected?.position}
          />
        )}
      </section>
      <p className="count-line" id="count" aria-live="polite">
        <b>{projects.length}</b>개 중 <b>{shown}</b>개
      </p>
      <Reveal className="project-grid" id="grid" count={shown}>
        {projects.slice(0, shown).map((project, index) => {
          const src = imageUrl(project.img);
          return (
            <button
              className={src ? "card pj reveal" : "card pj reveal missing"}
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
                    onError={({ currentTarget: img }) => {
                      img.hidden = true;
                      img.closest("button")?.classList.add("missing");
                    }}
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
        <button className="more" id="more" hidden={shown >= projects.length} onClick={() => setShown(next)}>
          더 보기 +{next - shown}
        </button>
      </div>
      {opened !== null && projects[opened] && (
        <ProjectDialog projects={projects} start={opened} onClose={() => setOpened(null)} />
      )}
    </>
  );
}



