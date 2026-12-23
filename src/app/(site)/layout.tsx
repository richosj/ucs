import type { ReactNode } from "react";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/inter/latin-800.css";
import "../../../css/common.css";
import "../../../css/main.css";
import "../../../css/sub.css";

export default function SiteLayout({ children }: { children: ReactNode }) {
  return <div className="ucs-site">{children}</div>;
}
