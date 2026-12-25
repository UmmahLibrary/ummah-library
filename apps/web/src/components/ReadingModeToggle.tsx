"use client";

import { useEffect, useState } from "react";
import { READING_MODE_EVENT, writeReadingMode } from "../lib/reader-prefs";
import { useT } from "../i18n/I18nProvider";

/**
 * Reading mode, mirroring Quran.com's two-level control:
 *  - "translation"  → verse-by-verse, each āyah with its translations
 *  - "reading"      → continuous mushaf, Arabic only
 *  - "reading-tr"   → continuous reading, Arabic with translations
 *
 * The value persists in `ul.readingMode` and drives visibility via the
 * `html[data-reading-mode]` attribute (restored pre-paint in layout.tsx). The
 * legacy stored value "reading" keeps working unchanged.
 */
type Mode = "translation" | "reading" | "reading-tr";
const MODES: readonly Mode[] = ["translation", "reading", "reading-tr"];
const isMode = (v: unknown): v is Mode => MODES.includes(v as Mode);

export function ReadingModeToggle() {
  const t = useT();
  const [mode, setMode] = useState<Mode>("translation");

  useEffect(() => {
    setMode((document.documentElement.dataset.readingMode as Mode) || "translation");

    // A synced change writes storage directly (bypassing choose()), so apply it
    // to the DOM here too — the toggle doesn't own a "sync to DOM" effect.
    const onSynced = (e: Event) => {
      const next = (e as CustomEvent<string>).detail;
      if (isMode(next)) {
        setMode(next);
        document.documentElement.dataset.readingMode = next;
      }
    };
    window.addEventListener(READING_MODE_EVENT, onSynced);
    return () => window.removeEventListener(READING_MODE_EVENT, onSynced);
  }, []);

  function choose(next: Mode) {
    setMode(next);
    document.documentElement.dataset.readingMode = next;
    void writeReadingMode(next);
  }

  const isReading = mode === "reading" || mode === "reading-tr";

  return (
    <div className="mode-toggle-wrap">
      <div className="mode-toggle" role="group" aria-label={t("rmode.label")}>
        <button
          type="button"
          className={mode === "translation" ? "chip chip--on" : "chip"}
          aria-pressed={mode === "translation"}
          onClick={() => choose("translation")}
        >
          {t("rmode.verse")}
        </button>
        <button
          type="button"
          className={isReading ? "chip chip--on" : "chip"}
          aria-pressed={isReading}
          // Entering reading mode keeps the last reading sub-choice, default Arabic.
          onClick={() => choose(mode === "reading-tr" ? "reading-tr" : "reading")}
        >
          {t("rmode.reading")}
        </button>
      </div>

      {isReading && (
        <div className="mode-toggle mode-toggle--sub" role="group" aria-label={t("rmode.content")}>
          <button
            type="button"
            className={mode === "reading" ? "chip chip--on" : "chip"}
            aria-pressed={mode === "reading"}
            onClick={() => choose("reading")}
          >
            {t("rmode.arabic")}
          </button>
          <button
            type="button"
            className={mode === "reading-tr" ? "chip chip--on" : "chip"}
            aria-pressed={mode === "reading-tr"}
            onClick={() => choose("reading-tr")}
          >
            {t("rmode.translations")}
          </button>
        </div>
      )}
    </div>
  );
}
