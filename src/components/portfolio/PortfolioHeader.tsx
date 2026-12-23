"use client";

import { SiteHeader } from "./SiteHeader";
import { usePathname } from "next/navigation";
import { useLayoutEffect } from "react";
import { navigation } from "@/lib/navigation";

export function PortfolioHeader() {
  const pathname = usePathname().replace(/\/$/, "");
  const section = navigation.find((item) => item.href === pathname)?.id;

  useLayoutEffect(() => {
    document.body.dataset.sec = section;
    let mounted = true;
    let frame: number;
    document.fonts.ready.then(() => {
      if (mounted) {
        frame = requestAnimationFrame(() => document.body.classList.add("ready"));
      }
    });
    return () => {
      mounted = false;
      cancelAnimationFrame(frame);
      delete document.body.dataset.sec;
      document.body.classList.remove("ready");
    };
  }, [section]);

  return <SiteHeader section={section} />;
}
