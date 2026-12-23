import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./admin.scss";

export const metadata: Metadata = {
  title: { default: "UCS Admin", template: "%s | UCS Admin" },
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <div className="ucs-admin">{children}</div>;
}
