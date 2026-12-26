/**
 * Kids mode progress (ADR 0041): which short surahs a child has finished.
 * Local to this device — the same `ul.kids.finished` shape as web.
 */
import { getJSON, setJSON } from "./storage";

const KEY = "ul.kids.finished";

export async function readKidsFinished(): Promise<Set<number>> {
  const raw = await getJSON<unknown[]>(KEY, [], Array.isArray);
  return new Set(raw.filter((n): n is number => Number.isInteger(n)));
}

export async function markKidsFinished(surah: number): Promise<void> {
  const next = await readKidsFinished();
  next.add(surah);
  await setJSON(KEY, [...next]);
}
