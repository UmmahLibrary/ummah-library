"use client";

import { useEffect, useState } from "react";
import { readTafsir, writeTafsir } from "../lib/tafsir";
import { useT } from "../i18n/I18nProvider";

interface TafsirMeta {
  id: string;
  name: string;
}

/** Single global tafsir-edition selector for the reader. */
export function TafsirPicker({ tafsirs }: { tafsirs: TafsirMeta[] }) {
  const tx = useT();
  const [id, setId] = useState(tafsirs[0]?.id ?? "");

  useEffect(() => {
    void readTafsir(tafsirs[0]?.id ?? "").then(setId);
  }, [tafsirs]);

  if (tafsirs.length <= 1) return null;

  return (
    <select
      className="audio-reciter"
      aria-label={tx("tp.edition")}
      value={id}
      onChange={(e) => {
        setId(e.target.value);
        void writeTafsir(e.target.value);
      }}
    >
      {tafsirs.map((t) => (
        <option key={t.id} value={t.id}>
          {tx("tp.label")} {t.name}
        </option>
      ))}
    </select>
  );
}
