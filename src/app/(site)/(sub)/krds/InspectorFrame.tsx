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

      // Fit the introduction in the UCS page. The report workspace scrolls independently.
      let inWorkspace = home.hidden;
      const sync = () => {
        if (inWorkspace !== home.hidden) {
          inWorkspace = home.hidden;
          window.scrollTo(0, 0);
        }
        wrapper.style.height = inWorkspace ? "" : home.offsetHeight + "px";
        wrapper.toggleAttribute("data-modal", !!doc.querySelector("dialog[open]"));
      };
      const size = new ResizeObserver(sync);
      size.observe(home);
      const state = new MutationObserver(sync);
      state.observe(home, { attributes: true, attributeFilter: ["hidden"] });
      doc.querySelectorAll("dialog").forEach(dialog =>
        state.observe(dialog, { attributes: true, attributeFilter: ["open"] })
      );
      sync();
      detach = () => {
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
