import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/portfolio/SiteHeader";
import "@fontsource/inter/latin-700.css";
import "@fontsource/inter/latin-800.css";
import "../../css/common.css";
import styles from "./not-found.module.css";

export const metadata: Metadata = { title: "404 — 페이지를 찾을 수 없습니다 | UCS" };

function Digit({ zero = false }: { zero?: boolean }) {
  const anchors = zero
    ? [[122, 56], [190, 132], [122, 208], [54, 132]]
    : [[134, 40], [60, 164], [160, 164], [160, 221], [210, 164], [160, 99]];
  return (
    <g className={styles.window}>
      <rect width="244" height="264" rx="18" fill="white" strokeWidth="3.5" />
      <path d="M190 0 H226 Q244 0 244 18 V22 H200 Q190 22 190 12Z" fill="var(--ink)" />
      <path d="M202 8l7 7m0-7-7 7m19-7 4 3.5-4 3.5m6-7 4 3.5-4 3.5" stroke="white" strokeWidth="2" />
      {zero ? (
        <>
          <ellipse cx="122" cy="132" rx="68" ry="76" strokeWidth="50" />
          <ellipse cx="122" cy="132" rx="68" ry="76" stroke="var(--green)" strokeWidth="43" />
          <g strokeWidth="1.8">
            <path d="M81 56H163 M81 208H163" />
            {[56, 208].map(y => <g key={y} fill="var(--ink)"><circle cx="81" cy={y} r="4" /><circle cx="163" cy={y} r="4" /></g>)}
          </g>
        </>
      ) : (
        <path
          d="M109 40H159L86 143H139V99H181V143H210V185H181V221H139V185H38V142Z"
          fill="currentColor" strokeWidth="3.5" strokeLinejoin="round"
        />
      )}
      {anchors.map(([x, y]) => <circle key={x + "-" + y} cx={x} cy={y} r="6.5" fill="white" strokeWidth="2.5" />)}
    </g>
  );
}

function ErrorArtwork() {
  return (
    <svg className={styles.art} viewBox="0 0 920 390" role="img" aria-label="404" fill="none" stroke="var(--ink)">
      <defs>
        <pattern id="error-dots" patternUnits="userSpaceOnUse" width="11" height="11">
          <circle cx="5" cy="5" r="1.7" fill="var(--ink)" stroke="none" />
        </pattern>
      </defs>
      <path fill="url(#error-dots)" stroke="none" d="M60 14H292V112H60Z M674 223H860V344H674Z" />
      <circle cx="767" cy="120" r="102" fill="var(--pink)" strokeWidth="3.5" />
      <rect x="63" y="201" width="128" height="135" rx="26" fill="var(--yellow)" strokeWidth="3.5" />
      <g transform="translate(119 44)" color="var(--blue)"><Digit /></g>
      <g transform="translate(557 30)" color="var(--orange)"><Digit /></g>
      <g transform="translate(338 103)">
        <Digit zero />
        <rect x="-8" y="-8" width="260" height="280" rx="3" stroke="var(--blue)" strokeWidth="2" />
        {[-8, 252].map(x => [-8, 272].map(y =>
          <circle key={x + "-" + y} cx={x} cy={y} r="7" fill="white" strokeWidth="2.5" />
        ))}
      </g>
      <g transform="translate(97 79)" strokeWidth="3">
        <rect width="45" height="134" rx="8" fill="white" />
        <path d="M0 16V8Q0 0 8 0H37Q45 0 45 8V16Z" fill="var(--ink)" />
        <rect x="6" y="23" width="33" height="32" rx="5" fill="var(--yellow)" />
        <circle cx="22.5" cy="39" r="8" fill="var(--ink)" />
        <rect x="6" y="60" width="33" height="32" rx="5" />
        <circle cx="22.5" cy="76" r="8" />
        <rect x="6" y="97" width="33" height="32" rx="5" />
        <path d="M15 121 30 106" />
        <g fill="white" strokeWidth="2"><circle cx="15" cy="121" r="3" /><circle cx="30" cy="106" r="3" /></g>
      </g>
      <g className={styles.cursor}>
        <path d="M581 80 626 97 604 104 596 126Z" fill="var(--ink)" stroke="white" strokeWidth="2.5" strokeLinejoin="round" />
      </g>
      <g transform="translate(788 225) rotate(26)" fill="var(--ink)">
        <path d="M0 0 22 32 9 49H-9L-22 32Z M-13 54H13V62H-13Z" />
        <path d="M0 0V27" stroke="white" strokeWidth="2.5" />
        <circle cy="28" r="5" fill="white" />
      </g>
    </svg>
  );
}

export default function NotFound() {
  return (
    <div className={`ucs-site ${styles.page}`}>
      <SiteHeader />
      <main className={styles.content}>
        <ErrorArtwork />
        <h1>페이지를 찾을 수 없습니다</h1>
        <p>주소가 잘못되었거나 페이지가 이동 또는 삭제되었을 수 있습니다.</p>
        <div className={styles.actions}>
          <Link href="/"><span aria-hidden="true">←</span> UCS 홈으로</Link>
          <Link href="/projects">프로젝트 보기 <span aria-hidden="true">→</span></Link>
        </div>
      </main>
    </div>
  );
}
