import { useEffect, useRef, useState } from "react";

/**
 * Reusable viewport-visibility hook powered by IntersectionObserver.
 * Keeps off-screen media from eagerly downloading or playing simultaneously.
 */
export function useInViewport({ rootMargin = "160px", threshold = 0.25, once = false } = {}) {
  const ref = useRef(null);
  const [inView, setInView] = useState(typeof IntersectionObserver === "undefined");

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        const visible = Boolean(entry?.isIntersecting);
        setInView(visible);
        if (visible && once) observer.disconnect();
      },
      { rootMargin, threshold }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [rootMargin, threshold, once]);

  return { ref, inView };
}

// Global coordinator ensuring only ONE video plays at a time across the web app
let activeVideoEl = null;

export function claimActiveVideo(el) {
  if (activeVideoEl && activeVideoEl !== el) {
    try {
      activeVideoEl.pause();
    } catch {}
  }
  activeVideoEl = el;
}

export function releaseActiveVideo(el) {
  if (activeVideoEl === el) {
    activeVideoEl = null;
  }
}
