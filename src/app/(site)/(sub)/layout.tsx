import Link from "next/link";
import type { ReactNode } from "react";
import { PortfolioHeader } from "@/components/portfolio/PortfolioHeader";

export default function PortfolioLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PortfolioHeader />
      <main>{children}</main>
      <footer className="foot">
        <span className="footer-brand"><b>UCS</b> Creative Service</span>
        <Link href="/">← 메인으로</Link>
      </footer>
    </>
  );
}

