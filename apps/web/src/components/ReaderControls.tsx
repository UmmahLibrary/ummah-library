"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { EditionManager } from "./EditionManager";
import { BOOKMARKS_EVENT, readBookmarks, toggleBookmark as toggleBm } from "../lib/bookmarks";
import { SCALE_EVENT, readScale, writeScale } from "../lib/reader-prefs";
import { writeLastRead } from "../lib/reader-prefs-store";
import { useT } from "../i18n/I18nProvider";

const SCALE_MIN = 0.8;
const SCALE_MAX = 1.8;

export function ReaderControls({
  surahNumber,
  backHref,
  backLabel,
}: {
  surahNumber: number;
  backHref?: string;
  backLabel?: string;
}) {
  const t = useT();
  const [bookmarked, setBookmarked] = useState(false);
  const [scale, setScale] = useState(1);

  // Hydrate from localStorage and record this surah as last-read.
  useEffect(() => {
    const loadBookmarked = () =>
      void readBookmarks().then((list) => setBookmarked(list.includes(surahNumber)));
    loadBookmarked();
    writeLastRead(surahNumber);

    const loadScale = () =>
      void readScale().then((s) => {
        setScale(s);
        document.documentElement.style.setProperty("--reading-scale", String(s));
      });
    loadScale();

    window.addEventListener(BOOKMARKS_EVENT, loadBookmarked);
    window.addEventListener(SCALE_EVENT, loadScale);
    return () => {
      window.removeEventListener(BOOKMARKS_EVENT, loadBookmarked);
      window.removeEventListener(SCALE_EVENT, loadScale);
    };
  }, [surahNumber]);

  // Functional setState so rapid A-/A+ taps in the same tick each apply on
  // top of the latest scale instead of racing on a stale `scale` closure.
  function changeScale(delta: number): void {
    setScale((prev) => {
      const next = Math.min(SCALE_MAX, Math.max(SCALE_MIN, Math.round((prev + delta) * 10) / 10));
      void writeScale(next);
      document.documentElement.style.setProperty("--reading-scale", String(next));
      return next;
    });
  }

  function toggleBookmark(): void {
    void toggleBm(surahNumber).then((next) => setBookmarked(next.includes(surahNumber)));
  }

  return (
    <div className="reader-controls">
      <div className="reader-controls-left">
        {backHref && (
          <Link href={backHref} className="back-link back-link--inline">
            ← {backLabel ?? "Back"}
          </Link>
        )}
        <button
          type="button"
          className="bookmark-btn"
          aria-pressed={bookmarked}
          onClick={toggleBookmark}
        >
          {bookmarked ? t("rc.bookmarked") : t("rc.bookmark")}
        </button>
        <div className="size-control" role="group" aria-label={t("rc.size")}>
          <button
            type="button"
            className="chip"
            onClick={() => changeScale(-0.1)}
            disabled={scale <= SCALE_MIN}
            aria-label={t("rc.smaller")}
          >
            A−
          </button>
          <button
            type="button"
            className="chip"
            onClick={() => changeScale(0.1)}
            disabled={scale >= SCALE_MAX}
            aria-label={t("rc.larger")}
          >
            A+
          </button>
        </div>
      </div>

      <EditionManager />
    </div>
  );
}
