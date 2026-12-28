"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ChevronLeft, ChevronRight, Maximize2, ExternalLink, X } from "lucide-react";
import s from "./templates.module.css";

const groups = [
  { name: "지도", code: "MAP", files: 4, note: "배경지도를 보려면 인터넷 연결이 필요합니다." },
  { name: "관리자", code: "ADMIN", files: 28, note: "예시 데이터로 동작합니다. 실제 개인정보를 입력하지 마세요." },
];
const items = [
  { group: 0, file: "type1", name: "기본형", desc: "목록에서 섬을 찾고 지도에서 관리 유형, 해역, 면적별로 결과를 좁혀 봅니다.", parts: ["도서 목록", "지도", "필터"], icon: "M1 6h22" },
  { group: 0, file: "type2", name: "좌측 메뉴형", desc: "왼쪽 메뉴에서 도서 목록과 지역별 트리를 전환하고, 선택한 섬의 위치와 상세 정보를 확인합니다.", parts: ["좌측 메뉴", "지역별 트리", "지도"], icon: "M1 6h22M8 6v11" },
  { group: 0, file: "type3", name: "검색 패널형", desc: "지도 위 검색창에서 조건을 고르고 검색 결과와 상세 정보를 나란히 확인합니다.", parts: ["지도", "검색 패널", "상세 정보"], icon: "M4 5h12v5H4z" },
  { group: 1, file: "index", name: "좌측 트리형", desc: "왼쪽에서 메뉴를 펼쳐 회원과 콘텐츠를 관리하고 대시보드에서 방문 통계와 최근 문의를 확인합니다.", parts: ["좌측 트리", "대시보드", "관리 메뉴"], icon: "M1 6h22M8 6v11M3 9h3M3 12h3" },
  { group: 1, file: "top", name: "상단 메뉴형", desc: "상단에서 메뉴를 펼쳐 관리 화면을 이동하고, 넓은 본문에서 통계와 목록을 확인합니다.", parts: ["상단 메뉴", "대시보드", "관리 메뉴"], icon: "M1 6h22M4 4h4M10 4h4M16 4h4" },
];
const number = (n: number) => String(n).padStart(2, "0");

export default function Workspace() {
  const [index, select] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const item = items[index];
  const group = groups[item.group];
  const bundle = "UCS" + group.code;
  const url = "/ucs/template-files/" + bundle.toLowerCase() + "/" + item.file + ".html";
  const move = (step: number) => select((i) => (i + step + items.length) % items.length);
  const title = <span><strong>{group.name}</strong> / {item.name}</span>;

  useEffect(() => {
    const preview = canvas.current!;
    const observer = new ResizeObserver(([entry]) => {
      preview.style.setProperty("--scale", String(Math.min(1, entry.contentRect.width / 1440)));
    });
    observer.observe(preview);
    return () => observer.disconnect();
  }, []);

  // Switch the same preview between an inline window and a modal without reloading it.
  function expand(full: boolean) {
    const viewer = dialog.current!;
    viewer.close();
    if (full) viewer.showModal();
    else viewer.show();
    setExpanded(full);
    toggle.current?.focus({preventScroll:true});
  }

  function bindPreview(doc: Document | null) {
    // Keyboard events from the embedded page do not bubble into the UCS window.
    doc?.addEventListener("keydown", event => {
      if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
      if (!dialog.current?.matches(":modal") || doc.querySelector(":modal")) return;
      event.preventDefault();
      expand(false);
    });
  }
  return (
    <section className={s.workspace} aria-label="화면 템플릿">
      <aside className={s.layers}>
        <h2>LAYERS</h2>
        {groups.map((g, i) => (
          <section key={g.code}>
            <h3><b>{number(i + 1)}</b>{g.name} <small>{g.code}</small></h3>
            {items.map((entry, n) => entry.group === i && (
              <button key={entry.name} aria-pressed={index === n} onClick={() => select(n)}>
                <svg width="23" height="18" viewBox="0 0 24 18" stroke="currentColor" fill="none" aria-hidden="true">
                  <rect x="1" y="1" width="22" height="16" rx="2" fill="var(--tint)" />
                  <path d={entry.icon} />
                </svg>
                {entry.name}<ChevronRight size={15} />
              </button>
            ))}
          </section>
        ))}
      </aside>
      <dialog className={s.center} ref={dialog} open
        aria-label={expanded ? "템플릿 크게보기" : "템플릿 미리보기"}
        onCancel={event => { event.preventDefault(); expand(false); }}>
        <div className={s.tools}>
          {title}
          <a href={url} target="_blank" rel="noopener" aria-label={item.name + " 새 탭에서 열기"}><ExternalLink size={14} />새 탭</a>
          <button ref={toggle} onClick={() => expand(!expanded)}>
            {expanded ? <><X size={16}/>닫기</> : <><Maximize2 size={14} />크게보기</>}
          </button>
          <div className={s.pager}>
            <button aria-label="이전 템플릿" onClick={() => move(-1)}><ChevronLeft size={16} /></button>
            <span><strong>{number(index + 1)}</strong> / {number(items.length)}</span>
            <button aria-label="다음 템플릿" onClick={() => move(1)}><ChevronRight size={16} /></button>
          </div>
        </div>
        <div ref={canvas} className={s.canvas}>
          <iframe key={url} src={url} title={bundle + " " + item.name + " 미리보기"}
            onLoad={event => bindPreview(event.currentTarget.contentDocument)} />
        </div>
      </dialog>
      <aside className={s.inspector}>
        <h2>INSPECTOR</h2>
        <div aria-live="polite">
          <small>{group.name} {group.code}</small>
          <h3>{item.name}</h3>
          <p>{item.desc}</p>
          <small>구성 영역</small>
          <ul>{item.parts.map(part => <li key={part}>{part}</li>)}</ul>
          <dl>
            <dt>기준</dt><dd>KRDS</dd>
            <dt>형식</dt><dd>HTML · CSS · JS</dd>
            <dt>파일</dt><dd>{bundle}.zip</dd>
          </dl>
          <p className={s.note}>HTML {group.files}개와 관련 파일이 모두 들어 있어요. 압축을 풀고 <b>index.html</b>을 열어 주세요.</p>
          <p className={s.note}>{group.note}</p>
        </div>
        <a className={s.download} href={"/ucs/template-files/" + bundle + ".zip"} download={bundle + ".zip"}>
          {bundle} 다운로드 <ArrowDown size={16} />
        </a>
      </aside>
    </section>
  );
}
