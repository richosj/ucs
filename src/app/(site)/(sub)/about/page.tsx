import { Letters } from "@/components/portfolio/Letters";
import { Numbers } from "@/components/portfolio/Numbers";
import { Reveal } from "@/components/portfolio/Reveal";
import { statistics } from "@/components/portfolio/statistics";
import { listProjects } from "@/lib/server/projects";

export const metadata = { title: "About — UCS Creative Service" };
export const dynamic = "force-dynamic";

function Word({ color, children }: { color: string; children: string }) {
  return <span className={`word c-${color}`}><i /><i />{children}</span>;
}

const services = [
  {
    color: "c-blue", name: "PLANNING", title: "기획",
    description: "체계적인 사이트 분석 및 개선 제안, UX와 트렌드 분석을 통한 통합 서비스를 제안합니다.",
    icon: (
      <>
        <circle cx="50" cy="44" r="30" fill="#fff" />
        <path d="M72 66 L104 96" />
        <path d="M36 44 H64 M50 30 V58" />
      </>
    ),
  },
  {
    color: "c-green", name: "DESIGN", title: "디자인",
    description: "최신 트렌드와 진보적인 기술로 지금까지의 경험을 뛰어넘는 새로운 UI/UX 디자인을 제공합니다.",
    icon: (
      <>
        <path d="M60 6 L100 62 L80 84 H40 L20 62 Z" fill="#fff" />
        <circle cx="60" cy="52" r="7" fill="#141414" />
        <path d="M60 6 V44" />
        <path d="M38 94 H82" />
      </>
    ),
  },
  {
    color: "c-orange", name: "PUBLISHING", title: "퍼블리싱",
    description: "비즈니스 모델별, 환경과 접근성에 맞는 다양한 플랫폼을 지원하며 표준화된 기본 환경을 설계합니다.",
    icon: (
      <>
        <rect x="8" y="12" width="104" height="76" rx="10" fill="#fff" />
        <path d="M8 30 H112" />
        <path d="M44 48 L30 60 L44 72 M76 48 L90 60 L76 72 M66 44 L54 76" />
      </>
    ),
  },
];

export default async function AboutPage() {
  const stats = statistics(await listProjects());
  return (
    <>
      <section className="hero">
        <div className="dotfield" />
        <h1 className="headline" aria-label="About"><Letters text="About" /></h1>
        <aside className="info-card">
          <h2><em>UCS:</em></h2>
          <ul>
            <li>Planning &amp; UX Research</li>
            <li>UI Design System</li>
            <li>Web Publishing</li>
            <li>Accessibility</li>
            <li>Prototyping</li>
          </ul>
        </aside>
      </section>
      <Reveal>
        <p className="statement reveal">
          UCS는 올포랜드 UI/UX팀의 <Word color="blue">기록</Word>이자{" "}
          <Word color="green">실험실</Word>입니다. <Word color="orange">기획</Word>부터{" "}
          <Word color="pink">디자인</Word>, <Word color="yellow">퍼블리싱</Word>까지
          사용자의 시선을 사로잡는 UI/UX를 만듭니다.
        </p>
        <div className="section-title"><h3>Numbers</h3><span>UCS 프로젝트 페이지 등록 기준</span></div>
        <Numbers stats={stats} />
        <div className="section-title"><h3>What we do</h3><span>UI Creative Service</span></div>
        <div className="services">
          {services.map(({ color, name, title, icon, description }) => (
            <div className="card svc reveal" key={name}>
              <div className={`face ${color}`}>
                <svg viewBox="0 0 120 100" aria-hidden="true">{icon}</svg>
              </div>
              <div className="body">
                <h4>{name}<small>{title}</small></h4>
                <p>{description}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="section-title"><h3>Contact</h3><span>UI/UX 업무 지원</span></div>
        <div className="card contact reveal">
          <h3>UI/UX 업무에 대한<br />지원이 필요하신가요?</h3>
          <div className="go">
            <a className="pill-btn main" href="https://ucs.all4land.com/ucs/support.do" target="_blank" rel="noopener">Support 요청 ↗</a>
            <a className="pill-btn" href="https://www.all4land.com/" target="_blank" rel="noopener">ALL4LAND ↗</a>
          </div>
        </div>
      </Reveal>
    </>
  );
}
