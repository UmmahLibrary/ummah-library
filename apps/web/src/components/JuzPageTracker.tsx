"use client";

import { useEffect } from "react";
import { recordMushafPage } from "../lib/reading-goals";

/** Whether the element is laid out (its reading mode is the one on screen). */
const shown = (el: Element) => el.getClientRects().length > 0;

/**
 * Records the Mushaf pages reached while scrolling the juzʾ reader, so reading
 * there counts towards plans and the khatma. Each page's first āyah carries a
 * `data-page` marker; `data-juz-end` marks the end of the text, where the last
 * page may be too short to reach the reading line. Renders nothing.
 */
export function JuzPageTracker({ firstPage, lastPage }: { firstPage: number; lastPage: number }) {
  useEffect(() => {
    let recorded = firstPage;
    // One write at a time: each reads the stored progress before updating it.
    let queue = recordMushafPage(firstPage);
    const record = (page: number) => {
      if (page === recorded) return;
      recorded = page;
      queue = queue.then(() => recordMushafPage(page)).catch(() => {});
    };
    const onScroll = () => {
      const line = window.innerHeight / 2;
      let page = 0;
      document.querySelectorAll<HTMLElement>("[data-page]").forEach((m) => {
        if (shown(m) && m.getBoundingClientRect().top <= line) page = Number(m.dataset.page);
      });
      const end = [...document.querySelectorAll("[data-juz-end]")].find(shown);
      if (end && end.getBoundingClientRect().top <= window.innerHeight) page = lastPage;
      if (page > 0) record(page);
    };
    // Capture, so it hears whichever element is scrolling.
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", onScroll, { capture: true });
  }, [firstPage, lastPage]);
  return null;
}
