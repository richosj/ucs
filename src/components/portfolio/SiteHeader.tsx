import Link from "next/link";
import { homeNavigation, navigation } from "@/lib/navigation";

type Section = (typeof navigation)[number]["id"];

export function SiteHeader({ section }: { section?: Section }) {
  return (
    <header className="topbar">
      <Link className="brand" href="/" aria-label="메인으로">
        <span className="logo">UCS</span>
        <small>Creative Service</small>
      </Link>
      <nav className="tabs" aria-label="메뉴">
        {(section === "templates" ? homeNavigation : navigation).map(({ id, label, href }) => (
          <Link
            key={id}
            href={href}
            className={id === section ? "on" : undefined}
            aria-current={id === section ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      <span className="top-meta">ALL4LAND UI/UX · Since 2017</span>
    </header>
  );
}

