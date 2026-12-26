/**
 * The pure parts of the app-wide recitation: which screen a recitation belongs
 * to, the link back to it, and the remembered listening place.
 */
import type { VerseKey } from "@ummahlibrary/core";

/** The reader a recitation was started from. `id` is a sūrah or juzʾ number. */
export interface AudioSource {
  kind: "surah" | "juz" | "kids";
  id: number;
}

export const sourceKey = (s: AudioSource): string => `${s.kind}:${s.id}`;

export const sameSource = (a: AudioSource, b: AudioSource): boolean =>
  a.kind === b.kind && a.id === b.id;

/** Deep link that opens the reader on the verse being recited. */
export function sourceUrl(source: AudioSource, verse: VerseKey): string {
  if (source.kind === "juz") return `ummahlibrary://juz/${source.id}`;
  if (source.kind === "kids") return `ummahlibrary://kids/${source.id}`;
  return `ummahlibrary://surah/${source.id}?aya=${verse.aya}`;
}

/** Where listening stopped, per reader (keyed by {@link sourceKey}). */
export type Places = Record<string, VerseKey>;

export function parsePlaces(raw: string | null): Places {
  if (!raw) return {};
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== "object" || Array.isArray(data)) return {};
    const places: Places = {};
    for (const [key, value] of Object.entries(data)) {
      const v = value as Partial<VerseKey> | null;
      if (v && Number.isInteger(v.sura) && Number.isInteger(v.aya)) {
        places[key] = { sura: v.sura!, aya: v.aya! };
      }
    }
    return places;
  } catch {
    return {};
  }
}

export function withPlace(places: Places, source: AudioSource, verse: VerseKey | null): Places {
  const next = { ...places };
  if (verse) next[sourceKey(source)] = { sura: verse.sura, aya: verse.aya };
  else delete next[sourceKey(source)];
  return next;
}
