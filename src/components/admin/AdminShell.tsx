"use client";

import {
  ChevronDown, ChevronRight, ExternalLink, FolderOpen, House, LogOut,
  PanelLeft, PanelTop, UserRound,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { logout } from "@/app/actions";
import Brand from "./Brand";

function Logout() {
  return (
    <form action={logout}>
      <button className="logout" type="submit"><LogOut />로그아웃</button>
    </form>
  );
}

export default function AdminShell({ children, username }: { children: ReactNode; username: string }) {
  const path = usePathname();
  const isNew = path.endsWith("/new");
  const title = isNew ? "프로젝트 등록" : path.endsWith("/edit") ? "프로젝트 수정" : "프로젝트 목록";
  const [top, setTop] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const [overlay, setOverlay] = useState<"account" | "menu" | null>(null);
  const account = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLButtonElement>(null);
  const horizontal = top || mobile;
  const open = horizontal ? overlay === "menu" : expanded;

  useEffect(() => {
    const screen = window.matchMedia("(max-width: 900px)");
    function resize() {
      setMobile(screen.matches);
      setOverlay(null);
    }
    resize();
    screen.addEventListener("change", resize);
    return () => screen.removeEventListener("change", resize);
  }, []);

  useEffect(() => {
    if (!overlay) return;
    const trigger = overlay === "account" ? account.current : menu.current;
    function dismiss(event: Event) {
      if (event.target instanceof Node && !trigger?.parentElement?.contains(event.target)) setOverlay(null);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOverlay(null);
        trigger?.focus();
      }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [overlay]);

  function navigateMenu(event: ReactKeyboardEvent<HTMLUListElement>) {
    const { key, target, currentTarget } = event;
    if (event.ctrlKey || event.altKey || event.metaKey || !(target instanceof HTMLElement)) return;
    const submenu = target.closest(".nav-panel");
    const row = horizontal && !submenu;
    const items = Array.from(currentTarget.querySelectorAll<HTMLElement>(
      row ? ":scope > li > :is(a,button)" : horizontal ? ".nav-panel a" : "a,button"
    )).filter(el => el.getClientRects().length);
    const index = items.indexOf(target);
    if (index < 0) return;
    if (key === "Home" || key === "End") {
      items.at(key === "Home" ? 0 : -1)?.focus();
    } else if (key === (row ? "ArrowRight" : "ArrowDown") || key === (row ? "ArrowLeft" : "ArrowUp")) {
      const step = key === "ArrowRight" || key === "ArrowDown" ? 1 : -1;
      if (row) items[(index + step + items.length) % items.length].focus();
      else if (horizontal && index + step < 0) menu.current?.focus();
      else items[index + step]?.focus();
    } else if (target === menu.current && (row ? ["ArrowUp", "ArrowDown"].includes(key) : key === "ArrowRight")) {
      if (row) setOverlay("menu");
      else setExpanded(true);
      requestAnimationFrame(() => {
        const links = currentTarget.querySelectorAll<HTMLAnchorElement>(".nav-panel a");
        links[key === "ArrowUp" ? links.length - 1 : 0]?.focus();
      });
    } else if (key === "ArrowLeft") {
      if (target === menu.current) setExpanded(false);
      if (submenu) menu.current?.focus();
    } else {
      return;
    }
    event.preventDefault();
  }

  return (
    <div className={horizontal ? "top-nav" : "side-nav"}>
      <a className="skip" href="#content">본문 바로가기</a>
      <header className="topbar">
        <div className="mast"><Brand href="/admin/projects" /></div>
        <nav className="crumbs" aria-label="현재 경로">
          <Link href="/admin/projects" aria-label="관리자 홈"><House /></Link>
          <ChevronRight />
          <span aria-current="page">{title}</span>
        </nav>
        <div className="utilities">
          <div className="layout-switch" role="group" aria-label="메뉴 배치">
            <button type="button" aria-pressed={!top} onClick={() => setTop(false)}><PanelLeft />좌측형</button>
            <button type="button" aria-pressed={top} onClick={() => setTop(true)}><PanelTop />상단형</button>
          </div>
          <div className="popup-wrap">
            <button
              type="button" ref={account} className="profile" aria-expanded={overlay === "account"}
              aria-controls="account" aria-label="내 계정 메뉴"
              onClick={() => setOverlay(overlay === "account" ? null : "account")}
            >
              <span className="avatar"><UserRound /></span>
              <span><b>{username}</b> 님</span><ChevronDown />
            </button>
            <div className="popup" id="account" hidden={overlay !== "account"}>
              <strong>{username} 님</strong>
              <Logout />
            </div>
          </div>
        </div>
      </header>
      {overlay === "menu" && <div className="scrim" />}
      <aside className="sidebar">
        <nav aria-label="주 메뉴">
          <ul className="nav-tree" onKeyDown={navigateMenu}>
            <li>
              <button
                className="on-path" type="button" aria-controls="nav-projects" aria-expanded={open}
                ref={menu} onClick={() => horizontal ? setOverlay(open ? null : "menu") : setExpanded(!open)}
              >
                <FolderOpen />프로젝트 관리
              </button>
              <div className="nav-panel" id="nav-projects" hidden={!open}>
                <h2>프로젝트 관리</h2>
                <ul>
                  <li>
                    <Link href="/admin/projects" onClick={() => setOverlay(null)} aria-current={!isNew ? "page" : undefined}>
                      프로젝트 목록
                    </Link>
                  </li>
                  <li>
                    <Link href="/admin/projects/new" onClick={() => setOverlay(null)} aria-current={isNew ? "page" : undefined}>
                      프로젝트 등록
                    </Link>
                  </li>
                </ul>
              </div>
            </li>
            <li><Link href="/"><House />UCS 홈</Link></li>
            <li><Link href="/projects" target="_blank" rel="noopener"><ExternalLink />프로젝트 보기<span className="sr-only"> (새 창)</span></Link></li>
          </ul>
        </nav>
        <Logout />
      </aside>
      <main id="content" tabIndex={-1}>{children}</main>
    </div>
  );
}
