import { Brand } from "@/components/portfolio/Brand";
import Link from "next/link";
import type { ReactNode } from "react";
import { PortfolioHeader } from "@/components/portfolio/PortfolioHeader";

export default function PortfolioLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PortfolioHeader />
      <main>{children}</main>
      <footer className="foot">
        <Brand />
        <Link href="/">← 메인으로</Link>
      </footer>
    </>
  );
}
