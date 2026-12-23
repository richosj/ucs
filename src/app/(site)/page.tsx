import Link from "next/link";
import type { CSSProperties } from "react";
import HomeStage from "@/components/home/HomeStage";
import { statistics } from "@/components/portfolio/statistics";
import { homeNavigation } from "@/lib/navigation";
import { listProjects } from "@/lib/server/projects";

export const metadata = { title: "UCS — Creative Archive & Lab" };
export const dynamic = "force-dynamic";

const services = [
  "Planning",
  "Design",
  "Web Publishing",
  "Prototyping",
  "Web Accessibility",
  "UX Optimization",
];

export default async function HomePage() {
  const { count, clients, firstYear, latestYear } = statistics(await listProjects());

  return (
    <HomeStage count={count} clients={clients} firstYear={firstYear ?? "—"} latestYear={latestYear ?? "—"}>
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
        {homeNavigation.map(({ id, href, label }) => <Link key={id} href={href}>{label}</Link>)}
      </nav>
      <div className="foot-pink">ALL4LAND UI/UX Team · Since 2017</div>
    </HomeStage>
  );
}
