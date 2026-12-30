"use client";

import { useEffect, useRef } from "react";
import styles from "./inspector.module.css";

export default function InspectorFrame() {
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const element = frame.current;
    const wrapper = element?.parentElement;
    if (!element || !wrapper) return;
    let detach: (() => void) | undefined;

    const attach = () => {
      detach?.();
      const doc = element.contentDocument;
      const home = doc?.getElementById("home");
      if (!doc || !home) return;

      const main = doc.querySelector("main");
      if (!main) return;
      // Keep a single scroll area from the site header to the footer on every step.
      const resetScroll = () => window.scrollTo(0, 0);
      const view = doc.defaultView;
      view?.addEventListener("hashchange", resetScroll);
      const sync = () => {
        wrapper.style.height = Math.ceil(main.getBoundingClientRect().height) + "px";
        wrapper.toggleAttribute("data-modal", !!doc.querySelector("dialog[open]"));
      };
      const size = new ResizeObserver(sync);
      size.observe(main);
      const state = new MutationObserver(sync);
      state.observe(home, { attributes: true, attributeFilter: ["hidden"] });
      doc.querySelectorAll("dialog").forEach(dialog =>
        state.observe(dialog, { attributes: true, attributeFilter: ["open"] })
      );
      sync();
      detach = () => {
        view?.removeEventListener("hashchange", resetScroll);
        size.disconnect();
        state.disconnect();
      };
    };

    element.addEventListener("load", attach);
    attach();
    return () => {
      element.removeEventListener("load", attach);
      detach?.();
    };
  }, []);

  return (
    <div className={styles.inspector}>
      <iframe title="KRDS Inspector" ref={frame} src="/ucs/krds/inspector/index.html" />
    </div>
  );
}
