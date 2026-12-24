"use client";

import { useEffect, useRef } from "react";

/**
 * Saves window scroll position (in sessionStorage) when navigating away
 * and restores it as soon as `isReady` is true (e.g., when cached TanStack Query
 * data renders immediately on Back navigation).
 */
export function useScrollRestoration(key: string, isReady: boolean) {
  const restoredRef = useRef(false);
  const storageKey = `scroll-pos:${key}`;

  // Save scroll position on scroll (throttled via rAF) and on unmount
  useEffect(() => {
    let ticking = false;
    const save = () => {
      try {
        sessionStorage.setItem(storageKey, String(window.scrollY));
      } catch {
        // Ignore storage errors (e.g., private browsing quota)
      }
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(() => {
          save();
          ticking = false;
        });
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
    };
  }, [storageKey]);

  // Restore once data is ready to render
  useEffect(() => {
    if (!isReady || restoredRef.current) return;
    restoredRef.current = true;

    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const y = parseInt(saved, 10);
        if (!Number.isNaN(y) && y > 0) {
          requestAnimationFrame(() => {
            window.scrollTo({ top: y, behavior: "instant" as ScrollBehavior });
          });
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, [isReady, storageKey]);
}
