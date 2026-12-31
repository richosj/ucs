import type { Metadata } from "next";
import type { ReactNode } from "react";
import "pretendard/dist/web/static/pretendard-subset.css";

export const metadata: Metadata = {
  title: "UCS — Creative Archive & Lab",
  // Metadata icon URLs are not prefixed with basePath automatically.
  icons: { icon: { url: "/ucs/favicon.ico", type: "image/x-icon" } },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
