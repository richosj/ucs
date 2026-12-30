"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { imageUrl, projectUrl, type Project } from "@/lib/project";
import { TargetIcon, typeStyle } from "./ProjectBadge";
import styles from "./ProjectDialog.module.css";

function Board({ name, file }: { name: string; file: string }) {
  const [dimensions, setDimensions] = useState<string | null>("—");
  const src = imageUrl(file);
  if (!src || dimensions === null) return null;
  return (
    <section className="doc-sec">
      <figure className="board">
        <figcaption className="lbl">
          <span><b>{name}</b> · {file.split(/[?#]/, 1)[0].split("/").pop()}</span>
          <span className="dim">{dimensions}</span>
        </figcaption>
        <div className="art">
          <img
            src={src}
            alt={`${name} 화면`}
            loading={name === "Main" ? "eager" : "lazy"}
            decoding="async"
            onLoad={({ currentTarget: image }) => setDimensions(`W ${image.naturalWidth}  H ${image.naturalHeight}`)}
            onError={() => setDimensions(null)}
          />
        </div>
      </figure>
    </section>
  );
}

interface ProjectDialogProps {
  projects: Project[];
  codeOf: (project: Project) => string;
  start: number;
  onClose: () => void;
}

const mobileQuery = "(max-width: 760px)";

export function ProjectDialog({ projects, codeOf, start, onClose }: ProjectDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const side = useRef<HTMLElement>(null);
  const [index, setIndex] = useState(start);
  const [showTop, setShowTop] = useState(false);
  const [mobile, setMobile] = useState(() => window.matchMedia(mobileQuery).matches);
  const project = projects[index];
  const link = projectUrl(project.url) || projectUrl(project.vurl);
  const typeImage = mobile ? project.tpm || project.tp : project.tp || project.tpm;
  const paragraphs = project.dc.split("\n").map((line) => line.trim()).filter(Boolean);

  function step(delta: number) {
    setIndex((current) => (current + delta + projects.length) % projects.length);
  }

  useEffect(() => {
    const media = window.matchMedia(mobileQuery);
    const resize = () => setMobile(media.matches);
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, []);

  useLayoutEffect(() => {
    const modal = dialog.current;
    if (!modal) return;
    modal.showModal();
    document.body.classList.add("doc-open");
    return () => {
      modal.close();
      document.body.classList.remove("doc-open");
    };
  }, []);

  useLayoutEffect(() => {
    if (dialog.current) dialog.current.scrollTop = 0;
    if (side.current) side.current.scrollTop = 0;
  }, [index]);

  return (
    <dialog
      ref={dialog}
      className={`doc open ${styles.dialog}`}
      id="doc"
      aria-label="프로젝트 상세"
      aria-modal="true"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onKeyDown={(e) => {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.key === "ArrowLeft") step(-1);
        if (e.key === "ArrowRight") step(1);
      }}
      onScroll={(e) => setShowTop(e.currentTarget.scrollTop > window.innerHeight * 0.8)}
    >
      <div className="doc-win" id="docWin">
        <aside className="doc-side" ref={side}>
          <div className="doc-ctrl">
            <span className="code"><TargetIcon type={project.ty} />{codeOf(project)}</span>
            <span className="sp" />
            <button data-step="-1" aria-label="이전 프로젝트" onClick={() => step(-1)}>←</button>
            <button data-step="1" aria-label="다음 프로젝트" onClick={() => step(1)}>→</button>
            <button className="x" data-close="" aria-label="닫기" onClick={onClose}>×</button>
          </div>
          <span className="tchip" style={typeStyle(project.ty)}>{project.ty}</span>
          <h2 aria-live="polite">{project.nm}</h2>
          {project.sn && <p className="sn">{project.sn}</p>}
          {link && (
            <a className="url" href={link} target="_blank" rel="noopener">
              <b>URL</b>
              <span>{link.replace(/^https?:\/\//, "").replace(/[#\s]+$/, "")}</span> ↗
            </a>
          )}
          <dl className="doc-props">
            <dt>CLIENT</dt><dd>{project.cl || "—"}</dd>
            <dt>DATE</dt><dd>{project.dt.trim() && project.dt.trim() !== "~" ? project.dt : "—"}</dd>
            <dt>YEAR</dt><dd>{project.y || "—"}</dd>
          </dl>
          <div className="doc-ov">
            <h3>Overview</h3>
            {paragraphs.map((paragraph, i) => <p key={i}>{paragraph}</p>)}
          </div>
        </aside>
        <div className="doc-main" key={project.id}>
          <Board name="Main" file={project.main} />
          {project.sub !== project.main && <Board name="Sub" file={project.sub} />}
          <Board key={typeImage} name="Type" file={typeImage} />
        </div>
      </div>
      <button
        className={showTop ? "to-top on" : "to-top"}
        id="toTop"
        aria-label="맨 위로"
        tabIndex={showTop ? 0 : -1}
        aria-hidden={!showTop}
        onClick={() => dialog.current?.scrollTo({
          top: 0,
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        })}
      >↑</button>
    </dialog>
  );
}
