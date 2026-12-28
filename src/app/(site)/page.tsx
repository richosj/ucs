import Link from "next/link";
import type { CSSProperties } from "react";
import HomeStage from "@/components/home/HomeStage";
import { homeNavigation } from "@/lib/navigation";

export const metadata = { title: "UCS — Creative Archive & Lab" };

const services = [
  "Planning",
  "Design",
  "Web Publishing",
  "Prototyping",
  "Web Accessibility",
  "UX Optimization",
];

export default function HomePage() {

  return (
    <HomeStage>
      <section className="info">
        <h2>
          <span className="t-u">U</span><span className="t-c">C</span><span className="t-s">S</span>:<i className="caret" />
        </h2>
        <ul>
          {services.map((text, i) => (
            <li key={text} style={{ "--i": i } as CSSProperties}>{text}</li>
          ))}
        </ul>
      </section>

      <nav className="menu" aria-label="메뉴">
        {homeNavigation.map(({ id, href, label }) => <Link key={id} href={href}>{label}{id === "krds" && <img src="/ucs/krds-tag.svg" width="134" height="48" alt="" />}</Link>)}
      </nav>
    </HomeStage>
  );
}
