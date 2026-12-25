"use client";

import { useEffect, useRef, useState } from "react";
import { resolveActiveTranslation } from "@ummahlibrary/core";
import {
  type EditionChoice,
  DEFAULT_EDITIONS,
  readEditions,
  readReadingTranslation,
  writeReadingTranslation,
} from "../lib/editions";
import { fetchCatalogue } from "../lib/catalogue";
import { TranslationSettings } from "./TranslationSettings";
import { useT } from "../i18n/I18nProvider";

/**
 * The single-translation picker for the "Reading → Translations" view, mirroring
 * Quran.com: a "Translation: …" dropdown listing the user's shortlisted editions
 * (single choice) plus a "Select Translations" entry that opens the full
 * {@link TranslationSettings} manager over the runtime catalogue (ADR 0011). The
 * choice persists in `ul.readingTranslation` and is broadcast to
 * {@link ReadingTranslationFlow}; no DOM is toggled here.
 */
export function ReadingTranslationPicker() {
  const t = useT();
  const [catalogue, setCatalogue] = useState<EditionChoice[]>([]);
  const [selected, setSelected] = useState<string[]>(DEFAULT_EDITIONS);
  const [active, setActive] = useState<string>(DEFAULT_EDITIONS[0]!);
  const [open, setOpen] = useState(false);
  const [managing, setManaging] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void Promise.all([readEditions(), readReadingTranslation()]).then(([ids, rtr]) => {
      setSelected(ids);
      setActive(resolveActiveTranslation(ids, rtr, DEFAULT_EDITIONS[0]!));
    });
    void fetchCatalogue().then(setCatalogue);
  }, []);

  // Close the dropdown on outside click or Escape.
  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const chosen = selected.map((id) => catalogue.find((e) => e.id === id) ?? { id, name: id });
  const activeName = catalogue.find((e) => e.id === active)?.name ?? active;

  function pick(id: string): void {
    setActive(id);
    void writeReadingTranslation(id);
    setOpen(false);
  }

  // When the shortlist changes in the manager, keep a valid active edition.
  function onManagerChange(next: Set<string>): void {
    const ids = [...next];
    const nextActive = resolveActiveTranslation(ids, active, DEFAULT_EDITIONS[0]!);
    setSelected(ids);
    setActive(nextActive);
    void writeReadingTranslation(nextActive);
  }

  return (
    <div className="rtr-bar">
      <div className="rtr-picker" ref={pickerRef}>
        <button
          type="button"
          className="rtr-trigger"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {t("rtr.label")} {activeName} <span aria-hidden="true">▾</span>
        </button>

        {open && (
          <div className="rtr-menu" role="menu">
            <p className="rtr-menu-head">{t("trans.mine")}</p>
            {chosen.map((e) => (
              <button
                key={e.id}
                type="button"
                role="menuitemradio"
                aria-checked={e.id === active}
                className={e.id === active ? "rtr-item rtr-item--on" : "rtr-item"}
                onClick={() => pick(e.id)}
              >
                {e.name}
              </button>
            ))}
            <button
              type="button"
              className="rtr-item rtr-manage"
              onClick={() => {
                setOpen(false);
                setManaging(true);
              }}
            >
              {t("rtr.select")}
            </button>
          </div>
        )}
      </div>

      {managing && (
        <TranslationSettings
          editions={catalogue}
          selected={new Set(selected)}
          onChange={onManagerChange}
          onClose={() => setManaging(false)}
        />
      )}
    </div>
  );
}
